import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { cacheTrackingFetch } from '../utils/cache-tracking-fetch';

// Create a function to generate request options with seed-based cache key
function getRequestOptions(seed?: number) {
  if (!process.env.HELICONE_API_KEY) return undefined;

  const headers: Record<string, string> = {
    'Helicone-Auth': `Bearer ${process.env.HELICONE_API_KEY}`,
    'Helicone-Target-URL': 'https://generativelanguage.googleapis.com',
  };

  // Enable caching for evals (can be disabled for chat)
  if (process.env.ENABLE_LLM_CACHE === 'true') {
    headers['Helicone-Cache-Enabled'] = 'true';
    // Include seed in cache key so each seed gets its own cache entry
    if (seed !== undefined) {
      headers['Helicone-Cache-Seed'] = seed.toString();
    }
  }

  return {
    baseUrl: 'https://gateway.helicone.ai',
    customHeaders: headers,
    // Use custom fetch to track cache status
    apiClient: 'cache-tracking-wrapper/1.0.0',
  };
}

// Configure Helicone proxy if enabled (default without seed)
const requestOptions = getRequestOptions();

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

// Export requestOptions and getRequestOptions so other files can use Helicone proxy too
export { requestOptions, getRequestOptions };

const model = genAI.getGenerativeModel(
  { model: 'gemini-2.5-flash' },
  requestOptions // RequestOptions go here, not in the constructor!
);


const initiateStream = weave.op(async function initiateStream(messages: MessageHistory, systemInstruction: string, conversationId?: string, seed?: number) {
  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  // Use seed-specific model if seed is provided for cache differentiation
  const modelToUse = seed !== undefined
    ? genAI.getGenerativeModel({ model: 'gemini-2.5-flash' }, getRequestOptions(seed))
    : model;

  // Use temperature=0 for deterministic responses when caching is enabled
  // Add seed if provided for additional randomization control
  const generationConfig = process.env.ENABLE_LLM_CACHE === 'true'
    ? { temperature: 0, ...(seed !== undefined && { seed }) }
    : (seed !== undefined ? { seed } : undefined);

  const requestConfig: any = {
    contents,
    systemInstruction: { role: 'system', parts: [{ text: systemInstruction }] },
  };

  if (generationConfig) {
    requestConfig.generationConfig = generationConfig;
  }

  const result = await modelToUse.generateContentStream(requestConfig);

  // Return both the result and conversation ID for tracking
  return { stream: result, conversationId };
});

async function* generateStream(messages: MessageHistory, instructions?: string, conversationId?: string, seed?: number): AsyncGenerator<string | { type: 'trace_url', url: string }> {
  const systemInstruction = instructions || exampleAgent.instructions;

  const { stream, conversationId: trackedConversationId } = await initiateStream(messages, systemInstruction, conversationId, seed);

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
