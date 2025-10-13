import { readdir, readFile, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { config } from 'dotenv';
import { Eval, EvalResult, EvalTrialResult } from '../types/evals';
import { getLastCacheStatus, resetCacheStatus } from '../utils/cache-tracking-fetch';

// Load environment variables from .env file
config({ path: resolve(__dirname, '../../../.env') });

async function loadEvals(): Promise<Eval[]> {
  const evalsDir = join(process.cwd(), 'evals');
  const files = await readdir(evalsDir);
  const evalFiles = files.filter(f => f.endsWith('.json') && f !== 'schema.json');

  const evals: Eval[] = [];
  for (const file of evalFiles) {
    const content = await readFile(join(evalsDir, file), 'utf-8');
    const evalData = JSON.parse(content) as Eval;
    evals.push(evalData);
  }

  return evals;
}

async function judgeResponse(
  openai: any,
  getRequestOptions: any,
  userMessage: string,
  actualResponse: string,
  expectedOutput: string,
  toolCalls?: Array<{ name: string; data: any }>,
  seed?: number
): Promise<{ passed: boolean; reasoning: string; judgeCacheStatus: 'HIT' | 'MISS' | 'DISABLED' }> {
  const requestOpts = getRequestOptions(seed);
  const judgeClient = new (await import('openai')).default({
    apiKey: process.env.OPENAI_API_KEY || '',
    ...(requestOpts || {}),
  });

  const toolCallsInfo = toolCalls && toolCalls.length > 0
    ? `\n\nTool calls made:\n${toolCalls.map(tc => `- ${tc.name}${tc.data ? `\n  Data returned: ${JSON.stringify(tc.data, null, 2)}` : ''}`).join('\n')}`
    : '\n\nNo tool calls were made.';

  const prompt = `You are an expert evaluator judging the quality of an AI assistant's response.

User's message: "${userMessage}"

AI's response: "${actualResponse}"
${toolCallsInfo}

Expected output: ${expectedOutput}

Based on the expected output, does the AI's response meet the quality standards?

Respond in the following JSON format:
{
  "passed": true or false,
  "reasoning": "Brief explanation of why the response did or did not meet the expected output"
}`;

  // Use temperature=0 for deterministic judge responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  resetCacheStatus(); // Reset before making the call
  const result = await judgeClient.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: prompt }],
    temperature,
    ...(seed !== undefined && { seed }),
  });
  const judgeCacheStatus = getLastCacheStatus(); // Capture cache status
  const responseText = result.choices[0]?.message?.content || '';

  // Extract JSON from the response
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Judge model did not return valid JSON');
  }

  const judgment = JSON.parse(jsonMatch[0]);
  return {
    passed: judgment.passed,
    reasoning: judgment.reasoning,
    judgeCacheStatus,
  };
}

async function runSingleTrial(
  exampleAgent: any,
  openai: any,
  getRequestOptions: any,
  evalData: Eval,
  seed: number,
  scenario?: string
): Promise<EvalTrialResult> {
  try {
    // Validate that we have input
    if (!evalData.input || evalData.input.length === 0) {
      throw new Error('No input found in eval');
    }

    // Get the last user message for the judge
    const lastUserMessage = evalData.input
      .filter(m => m.role === 'user')
      .pop();

    if (!lastUserMessage) {
      throw new Error('No user message found in eval');
    }

    // Pass the full message history to the agent with seed and scenario
    resetCacheStatus(); // Reset before agent call
    let actualResponse = '';
    const toolCalls: Array<{ name: string; data: any }> = [];

    for await (const chunk of exampleAgent.generateStream(evalData.input, undefined, undefined, seed, scenario)) {
      if (typeof chunk === 'object') {
        // Capture tool calls
        if (chunk.type === 'tool_call') {
          toolCalls.push({
            name: chunk.name!,
            data: chunk.data
          });
        }
        // Skip trace URLs
      } else {
        // Text chunk
        actualResponse += chunk;
      }
    }
    const agentCacheStatus = getLastCacheStatus(); // Capture agent cache status

    // Use LLM as judge to evaluate the response
    const judgment = await judgeResponse(
      openai,
      getRequestOptions,
      lastUserMessage.content,
      actualResponse.trim(),
      evalData.expectedOutput,
      toolCalls,
      seed
    );

    return {
      seed,
      passed: judgment.passed,
      actualResponse: actualResponse.trim(),
      judgeReasoning: judgment.reasoning,
      agentCacheStatus,
      judgeCacheStatus: judgment.judgeCacheStatus,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    };
  } catch (error) {
    return {
      seed,
      passed: false,
      actualResponse: '',
      judgeReasoning: '',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function runEval(exampleAgent: any, openai: any, getRequestOptions: any, evalData: Eval): Promise<EvalResult> {
  const numTrials = evalData.numTrials ?? 10;
  const passThreshold = evalData.passThreshold ?? 80;
  const scenario = evalData.scenario;

  // Run multiple trials with different seeds in parallel
  const trialPromises = Array.from({ length: numTrials }, (_, i) =>
    runSingleTrial(exampleAgent, openai, getRequestOptions, evalData, i, scenario)
  );

  const trials = await Promise.all(trialPromises);

  // Calculate pass rate
  const passedTrials = trials.filter(r => r.passed).length;
  const passRate = (passedTrials / numTrials) * 100;
  const overallPassed = passRate >= passThreshold;

  return {
    name: evalData.name,
    passed: overallPassed,
    expectedOutput: evalData.expectedOutput,
    trials,
    passRate,
    scenario,
  };
}

async function main() {
  console.log('🧪 Running evals...\n');

  // Import agent after env is loaded
  const { exampleAgent, openai, getRequestOptions } = await import('../agents/example-agent');

  // Load all eval files
  const evals = await loadEvals();
  console.log(`Found ${evals.length} eval(s)\n`);

  // Run each eval
  const results: EvalResult[] = [];
  for (const evalData of evals) {
    const numTrials = evalData.numTrials ?? 10;
    const passThreshold = evalData.passThreshold ?? 80;
    const scenarioInfo = evalData.scenario ? ` [scenario: ${evalData.scenario}]` : '';
    console.log(`Running: ${evalData.name}${scenarioInfo} (${numTrials} trials, ${passThreshold}% pass threshold)...`);

    const result = await runEval(exampleAgent, openai, getRequestOptions, evalData);
    results.push(result);

    console.log(result.passed ? '✅ PASSED' : '❌ FAILED');
    console.log(`  Pass rate: ${result.passRate.toFixed(1)}% (${result.trials.filter(r => r.passed).length}/${result.trials.length})`);

    // Show details for failed trials if overall failed
    if (!result.passed) {
      const failedTrials = result.trials.filter(r => !r.passed);
      console.log(`  Failed trials (seeds): ${failedTrials.map(r => r.seed).join(', ')}`);

      // Show first failed trial details
      const firstFail = failedTrials[0];
      if (firstFail) {
        if (firstFail.error) {
          console.log(`  Sample error (seed ${firstFail.seed}): ${firstFail.error}`);
        } else {
          console.log(`  Sample response (seed ${firstFail.seed}): "${firstFail.actualResponse}"`);
          console.log(`  Sample judge reasoning: ${firstFail.judgeReasoning}`);
        }
      }
    } else {
      // Show first successful trial
      const firstPass = result.trials.find(r => r.passed);
      if (firstPass) {
        console.log(`  Sample response (seed ${firstPass.seed}): "${firstPass.actualResponse}"`);
      }
    }

    console.log('');
  }

  // Summary
  const passed = results.filter(r => r.passed).length;
  const failed = results.length - passed;
  console.log('━'.repeat(50));
  console.log(`Summary: ${passed} passed, ${failed} failed out of ${results.length} total`);
  console.log('━'.repeat(50));

  // Save results to JSON file
  const resultsPath = join(process.cwd(), 'eval-results.json');
  await writeFile(resultsPath, JSON.stringify(results, null, 2));
  console.log(`\nResults saved to: ${resultsPath}`);

  // Exit with error code if any failed
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(console.error);
