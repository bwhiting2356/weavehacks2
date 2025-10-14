import { Message } from './messages';

export interface Eval {
  name: string;
  input: Message[];
  expectedOutput: string;
  numTrials?: number;
  passThreshold?: number;
  scenario?: string;
}

export interface EvalWithFilename extends Eval {
  filename: string;
}

export interface EvalTrialResult {
  seed: number;
  passed: boolean;
  actualResponse: string;
  judgeReasoning: string;
  error?: string;
  agentCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
  judgeCacheStatus?: 'HIT' | 'MISS' | 'DISABLED';
  toolCalls?: Array<{
    name: string;
    data: any;
  }>;
}

export interface EvalResult {
  name: string;
  passed: boolean;
  expectedOutput: string;
  trials: EvalTrialResult[];
  passRate: number;
  scenario?: string;
}
