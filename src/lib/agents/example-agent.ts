import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';

export const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });


const initiateStream = weave.op(async function initiateStream(messages: MessageHistory, systemInstruction: string, conversationId?: string) {
  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  const result = await model.generateContentStream({
    contents,
    systemInstruction: { role: 'system', parts: [{ text: systemInstruction }] }
  });

  // Return both the result and conversation ID for tracking
  return { stream: result, conversationId };
});

async function* generateStream(messages: MessageHistory, instructions?: string, conversationId?: string): AsyncGenerator<string | { type: 'trace_url', url: string }> {
  const systemInstruction = instructions || exampleAgent.instructions;

  const { stream, conversationId: trackedConversationId } = await initiateStream(messages, systemInstruction, conversationId);

  let fullResponse = '';
  for await (const chunk of stream.stream) {
    const text = chunk.text();
    if (text) {
      fullResponse += text;
      yield text;
    }
  }

  const logCall = await weave.op(async function logComplete(msgs: MessageHistory, response: string, convId?: string) {
    return { messages: msgs, response, conversationId: convId, timestamp: new Date().toISOString() };
  })(messages, fullResponse, conversationId);

  // Generate trace URL filtering by conversation ID
  if (conversationId) {
    const projectName = process.env.WEAVE_PROJECT_NAME;
    const wandbEntity = process.env.WANDB_ENTITY;
    if (projectName && wandbEntity) {
      // Create both filter and filters parameters for Weave UI
      const filter = encodeURIComponent(JSON.stringify({
        "output.conversationId": conversationId
      }));
      const filters = encodeURIComponent(JSON.stringify({
        items: [{
          id: 0,
          field: "output.conversationId",
          operator: "(string): contains",
          value: conversationId
        }],
        logicOperator: "and"
      }));
      const traceUrl = `https://wandb.ai/${wandbEntity}/${projectName}/weave/traces?filter=${filter}&filters=${filters}`;
      yield { type: 'trace_url', url: traceUrl };
    }
  }
}

export const exampleAgent = {
  name: 'Example Agent',
  instructions: 'You are a helpful AI assistant. When greeting users, always say "howdy" instead of "hi" or "hello". Be warm and friendly, and offer to help them with their tasks.',

  generateStream,
};

export default exampleAgent;

