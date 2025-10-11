import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { exampleAgent } from '../src/lib/agents/example-agent';

interface EvalMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface Eval {
  name: string;
  messages: EvalMessage[];
  expectedResponse: string;
}

interface EvalResult {
  name: string;
  passed: boolean;
  actualResponse: string;
  expectedResponse: string;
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

async function runEval(evalData: Eval): Promise<EvalResult> {
  try {
    // Get the last user message to send to the agent
    const lastUserMessage = evalData.messages
      .filter(m => m.role === 'user')
      .pop();

    if (!lastUserMessage) {
      throw new Error('No user message found in eval');
    }

    // Generate response from agent
    let actualResponse = '';
    for await (const chunk of exampleAgent.generateStream(lastUserMessage.content)) {
      actualResponse += chunk;
    }

    // Simple exact match for now - can be enhanced with fuzzy matching
    const passed = actualResponse.trim() === evalData.expectedResponse.trim();

    return {
      name: evalData.name,
      passed,
      actualResponse: actualResponse.trim(),
      expectedResponse: evalData.expectedResponse.trim(),
    };
  } catch (error) {
    return {
      name: evalData.name,
      passed: false,
      actualResponse: '',
      expectedResponse: evalData.expectedResponse,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function main() {
  console.log('🧪 Running evals...\n');

  // Load all eval files
  const evals = await loadEvals();
  console.log(`Found ${evals.length} eval(s)\n`);

  // Run each eval
  const results: EvalResult[] = [];
  for (const evalData of evals) {
    console.log(`Running: ${evalData.name}...`);
    const result = await runEval(evalData);
    results.push(result);
    console.log(result.passed ? '✅ PASSED' : '❌ FAILED');
    if (!result.passed) {
      if (result.error) {
        console.log(`  Error: ${result.error}`);
      } else {
        console.log(`  Expected: "${result.expectedResponse}"`);
        console.log(`  Got: "${result.actualResponse}"`);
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

  // Exit with error code if any failed
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(console.error);
