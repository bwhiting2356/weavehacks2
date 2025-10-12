import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { cacheTrackingFetch } from '../utils/cache-tracking-fetch';

// Configure Helicone proxy if enabled
const requestOptions = process.env.HELICONE_API_KEY ? {
  baseUrl: 'https://gateway.helicone.ai',
  customHeaders: {
    'Helicone-Auth': `Bearer ${process.env.HELICONE_API_KEY}`,
    'Helicone-Target-URL': 'https://generativelanguage.googleapis.com',
    // Enable caching for evals (can be disabled for chat)
    ...(process.env.ENABLE_LLM_CACHE === 'true' && {
      'Helicone-Cache-Enabled': 'true',
    }),
  },
  // Use custom fetch to track cache status
  apiClient: 'cache-tracking-wrapper/1.0.0',
} : undefined;

// Override global fetch if Helicone is enabled for cache tracking
if (process.env.HELICONE_API_KEY && typeof globalThis !== 'undefined') {
  (globalThis as any).fetch = cacheTrackingFetch;
}

// Debug logging
if (requestOptions) {
  console.log('✅ Helicone proxy enabled');
  console.log('  - Base URL:', requestOptions.baseUrl);
  console.log('  - Cache enabled:', process.env.ENABLE_LLM_CACHE === 'true');
} else {
  console.log('⚠️  Helicone proxy NOT enabled (no API key found)');
}

export const genAI = new GoogleGenerativeAI(
  process.env.GOOGLE_GENERATIVE_AI_API_KEY || ''
);

// Export requestOptions so other files can use Helicone proxy too
export { requestOptions };

const model = genAI.getGenerativeModel(
  { model: 'gemini-2.5-flash' },
  requestOptions // RequestOptions go here, not in the constructor!
);


const initiateStream = weave.op(async function initiateStream(messages: MessageHistory, systemInstruction: string, conversationId?: string) {
  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  // Use temperature=0 for deterministic responses when caching is enabled
  const generationConfig = process.env.ENABLE_LLM_CACHE === 'true'
    ? { temperature: 0 }
    : undefined;

  const result = await model.generateContentStream({
    contents,
    systemInstruction: { role: 'system', parts: [{ text: systemInstruction }] },
    ...(generationConfig && { generationConfig }),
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
  instructions: 'You are a helpful AI assistant. Always greet users warmly and offer to help them with their tasks.',

  generateStream,
};

export default exampleAgent;
