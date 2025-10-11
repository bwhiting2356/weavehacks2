import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';

// Centralized Google AI configuration
export const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');
// Using Gemini 2.5 Flash - the current stable fast model
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

// Wrap the initial call with Weave tracing
const initiateStream = weave.op(async function initiateStream(message: string) {
  return await model.generateContentStream(message);
});

// Streaming function that uses the traced initiation
async function* generateStream(message: string) {
  const result = await initiateStream(message);

  let fullResponse = '';
  for await (const chunk of result.stream) {
    const text = chunk.text();
    if (text) {
      fullResponse += text;
      yield text;
    }
  }

  // Log the complete response with Weave
  await weave.op(async function logComplete(msg: string, response: string) {
    return { message: msg, response, timestamp: new Date().toISOString() };
  })(message, fullResponse);
}

export const exampleAgent = {
  name: 'Example Agent',
  instructions: 'You are a helpful AI assistant that can help users with various tasks.',

  generateStream: generateStream,
};

export default exampleAgent;
