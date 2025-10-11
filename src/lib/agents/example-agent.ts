import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

// Wrap the generate function with Weave tracing
const generateWithTrace = weave.op(async function generate(message: string) {
  const result = await model.generateContent(message);
  const response = result.response;
  const text = response.text();

  return { text };
});

// Streaming version
async function* generateStream(message: string) {
  const result = await model.generateContentStream(message);

  for await (const chunk of result.stream) {
    const text = chunk.text();
    if (text) {
      yield text;
    }
  }
}

export const exampleAgent = {
  name: 'Example Agent',
  instructions: 'You are a helpful AI assistant that can help users with various tasks.',

  generate: generateWithTrace,
  generateStream: generateStream,
};

export default exampleAgent;
