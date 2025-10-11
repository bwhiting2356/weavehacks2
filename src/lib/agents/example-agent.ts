import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';

export const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

const initiateStream = weave.op(async function initiateStream(messages: MessageHistory) {
  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  return await model.generateContentStream({ contents });
});

async function* generateStream(messages: MessageHistory) {
  const result = await initiateStream(messages);

  let fullResponse = '';
  for await (const chunk of result.stream) {
    const text = chunk.text();
    if (text) {
      fullResponse += text;
      yield text;
    }
  }

  await weave.op(async function logComplete(msgs: MessageHistory, response: string) {
    return { messages: msgs, response, timestamp: new Date().toISOString() };
  })(messages, fullResponse);
}

export const exampleAgent = {
  name: 'Example Agent',
  instructions: 'You are a helpful AI assistant that can help users with various tasks.',

  generateStream,
};

export default exampleAgent;
