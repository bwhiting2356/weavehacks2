import { Mastra } from '@mastra/core';
import { GoogleGenerativeAI } from '@google/generative-ai';

export const genAI = new GoogleGenerativeAI(
  process.env.GOOGLE_API_KEY || ''
);

export const mastra = new Mastra({
  // Add your Mastra configuration here
});

export default mastra;
