import { readdir, readFile, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { config } from 'dotenv';
import { Eval, EvalResult } from '../src/lib/types/evals';
import { getLastCacheStatus, resetCacheStatus } from '../src/lib/utils/cache-tracking-fetch';

// Load environment variables from .env file
config({ path: resolve(__dirname, '../.env') });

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
  genAI: any,
  requestOptions: any,
  userMessage: string,
  actualResponse: string,
  expectedOutput: string
): Promise<{ passed: boolean; reasoning: string; judgeCacheStatus: 'HIT' | 'MISS' | 'DISABLED' }> {
  const judgeModel = genAI.getGenerativeModel(
    { model: 'gemini-2.5-flash' },
    requestOptions // Use Helicone proxy for judge too!
  );

  const prompt = `You are an expert evaluator judging the quality of an AI assistant's response.

User's message: "${userMessage}"

AI's response: "${actualResponse}"

Expected output: ${expectedOutput}

Based on the expected output, does the AI's response meet the quality standards?

Respond in the following JSON format:
{
  "passed": true or false,
  "reasoning": "Brief explanation of why the response did or did not meet the expected output"
}`;

  // Use temperature=0 for deterministic judge responses when caching is enabled
  const generationConfig = process.env.ENABLE_LLM_CACHE === 'true'
    ? { temperature: 0 }
    : undefined;

  resetCacheStatus(); // Reset before making the call
  const result = await judgeModel.generateContent(
    prompt,
    ...(generationConfig ? [{ generationConfig }] : [])
  );
  const judgeCacheStatus = getLastCacheStatus(); // Capture cache status
  const responseText = result.response.text();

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

async function runEval(exampleAgent: any, genAI: any, evalData: Eval): Promise<EvalResult> {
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

    // Pass the full message history to the agent
    resetCacheStatus(); // Reset before agent call
    let actualResponse = '';
    for await (const chunk of exampleAgent.generateStream(evalData.input)) {
      // Filter out trace URLs (they're objects, not strings)
      if (typeof chunk === 'string') {
        actualResponse += chunk;
      }
    }
    const agentCacheStatus = getLastCacheStatus(); // Capture agent cache status

    // Use LLM as judge to evaluate the response
    // Import requestOptions from agent module
    const { requestOptions } = await import('../src/lib/agents/example-agent');
    const judgment = await judgeResponse(
      genAI,
      requestOptions,
      lastUserMessage.content,
      actualResponse.trim(),
      evalData.expectedOutput
    );

    return {
      name: evalData.name,
      passed: judgment.passed,
      actualResponse: actualResponse.trim(),
      expectedOutput: evalData.expectedOutput,
      judgeReasoning: judgment.reasoning,
      agentCacheStatus,
      judgeCacheStatus: judgment.judgeCacheStatus,
    };
  } catch (error) {
    return {
      name: evalData.name,
      passed: false,
      actualResponse: '',
      expectedOutput: evalData.expectedOutput,
      judgeReasoning: '',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function main() {
  console.log('🧪 Running evals...\n');

  // Import agent after env is loaded
  const { exampleAgent, genAI } = await import('../src/lib/agents/example-agent');

  // Load all eval files
  const evals = await loadEvals();
  console.log(`Found ${evals.length} eval(s)\n`);

  // Run each eval
  const results: EvalResult[] = [];
  for (const evalData of evals) {
    console.log(`Running: ${evalData.name}...`);
    const result = await runEval(exampleAgent, genAI, evalData);
    results.push(result);
    console.log(result.passed ? '✅ PASSED' : '❌ FAILED');

    // Show cache status
    const agentCache = result.agentCacheStatus === 'HIT' ? '💾' : result.agentCacheStatus === 'MISS' ? '🔄' : '⚪';
    const judgeCache = result.judgeCacheStatus === 'HIT' ? '💾' : result.judgeCacheStatus === 'MISS' ? '🔄' : '⚪';
    console.log(`  Cache: Agent ${agentCache} ${result.agentCacheStatus || 'N/A'} | Judge ${judgeCache} ${result.judgeCacheStatus || 'N/A'}`);

    if (!result.passed) {
      if (result.error) {
        console.log(`  Error: ${result.error}`);
      } else {
        console.log(`  Response: "${result.actualResponse}"`);
        console.log(`  Judge reasoning: ${result.judgeReasoning}`);
      }
    } else {
      console.log(`  Response: "${result.actualResponse}"`);
      console.log(`  Judge reasoning: ${result.judgeReasoning}`);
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
