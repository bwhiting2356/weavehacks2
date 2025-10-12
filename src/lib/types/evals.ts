import { Message } from './messages';

export interface Eval {
  name: string;
  input: Message[];
  expectedOutput: string;
  numRuns?: number;
  passThreshold?: number;
}

export interface EvalWithFilename extends Eval {
  filename: string;
}

export interface EvalRunResult {
  seed: number;
  passed: boolean;
  actualResponse: string;
  judgeReasoning: string;
  error?: string;
  agentCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
  judgeCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
}

export interface EvalResult {
  name: string;
  passed: boolean;
  expectedOutput: string;
  runs: EvalRunResult[];
  passRate: number;
}
