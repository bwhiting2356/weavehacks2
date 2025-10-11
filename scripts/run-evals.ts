import { readdir, readFile } from 'fs/promises';
import { join } from 'path';

// Load environment variables from .env file
async function loadEnv() {
  try {
    const envPath = join(process.cwd(), '.env');
    const envContent = await readFile(envPath, 'utf-8');
    const lines = envContent.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [key, ...valueParts] = trimmed.split('=');
        if (key && valueParts.length > 0) {
          const value = valueParts.join('=').trim();
          process.env[key.trim()] = value;
        }
      }
    }
  } catch (error) {
    console.error('Warning: Could not load .env file');
  }
}

interface EvalMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface Eval {
  name: string;
  messages: EvalMessage[];
  criteria: string;
}

interface EvalResult {
  name: string;
  passed: boolean;
  actualResponse: string;
  criteria: string;
  judgeReasoning: string;
  error?: string;
}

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
  userMessage: string,
  actualResponse: string,
  criteria: string
): Promise<{ passed: boolean; reasoning: string }> {
  const judgeModel = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

  const prompt = `You are an expert evaluator judging the quality of an AI assistant's response.

User's message: "${userMessage}"

AI's response: "${actualResponse}"

Evaluation criteria: ${criteria}

Based on the criteria, does the AI's response meet the quality standards?

Respond in the following JSON format:
{
  "passed": true or false,
  "reasoning": "Brief explanation of why the response did or did not meet the criteria"
}`;

  const result = await judgeModel.generateContent(prompt);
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
  };
}

async function runEval(exampleAgent: any, genAI: any, evalData: Eval): Promise<EvalResult> {
  try {
    // Validate that we have messages
    if (!evalData.messages || evalData.messages.length === 0) {
      throw new Error('No messages found in eval');
    }

    // Get the last user message for the judge
    const lastUserMessage = evalData.messages
      .filter(m => m.role === 'user')
      .pop();

    if (!lastUserMessage) {
      throw new Error('No user message found in eval');
    }

    // Pass the full message history to the agent
    let actualResponse = '';
    for await (const chunk of exampleAgent.generateStream(evalData.messages)) {
      actualResponse += chunk;
    }

    // Use LLM as judge to evaluate the response
    const judgment = await judgeResponse(
      genAI,
      lastUserMessage.content,
      actualResponse.trim(),
      evalData.criteria
    );

    return {
      name: evalData.name,
      passed: judgment.passed,
      actualResponse: actualResponse.trim(),
      criteria: evalData.criteria,
      judgeReasoning: judgment.reasoning,
    };
  } catch (error) {
    return {
      name: evalData.name,
      passed: false,
      actualResponse: '',
      criteria: evalData.criteria,
      judgeReasoning: '',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function main() {
  console.log('🧪 Running evals...\n');

  // Load environment variables first
  await loadEnv();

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

  // Exit with error code if any failed
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(console.error);
