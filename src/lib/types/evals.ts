import { Message } from './messages';

export interface Eval {
  name: string;
  input: Message[];
  expectedOutput: string;
}

export interface EvalWithFilename extends Eval {
  filename: string;
}

export interface EvalResult {
  name: string;
  passed: boolean;
  actualResponse: string;
  expectedOutput: string;
  judgeReasoning: string;
  error?: string;
  agentCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
  judgeCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
}
