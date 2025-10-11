import { Message } from './messages';

export interface Eval {
  name: string;
  messages: Message[];
  criteria: string;
}

export interface EvalWithFilename extends Eval {
  filename: string;
}

export interface EvalResult {
  name: string;
  passed: boolean;
  actualResponse: string;
  criteria: string;
  judgeReasoning: string;
  error?: string;
}
