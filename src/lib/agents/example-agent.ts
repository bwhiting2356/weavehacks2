import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

export const exampleAgent = {
  name: 'Example Agent',
  instructions: 'You are a helpful AI assistant that can help users with various tasks.',

  async generate(message: string) {
    const result = await model.generateContent(message);
    const response = result.response;
    const text = response.text();

    return { text };
  },
};

export default exampleAgent;
