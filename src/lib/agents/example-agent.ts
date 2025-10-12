import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { cacheTrackingFetch } from '../utils/cache-tracking-fetch';
import { ordersAgent } from './orders-agent';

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

export const genAI = new GoogleGenerativeAI(
  process.env.GOOGLE_GENERATIVE_AI_API_KEY || ''
);

// Export requestOptions and getRequestOptions so other files can use Helicone proxy too
export { requestOptions, getRequestOptions };

const model = genAI.getGenerativeModel(
  { model: 'gemini-2.5-flash' },
  requestOptions // RequestOptions go here, not in the constructor!
);


const initiateStream = weave.op(async (messages: MessageHistory, systemInstruction: string, conversationId?: string, seed?: number) => {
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

async function* generateStream(messages: MessageHistory, instructions?: string, conversationId?: string, seed?: number): AsyncGenerator<string | { type: 'trace_url' | 'tool_call', url?: string, name?: string, data?: any }> {
  const systemInstruction = instructions || exampleAgent.instructions;

  // Check if this is an orders-related query and delegate to orders agent
  const lastMessage = messages[messages.length - 1];
  if (lastMessage && lastMessage.role === 'user') {
    const query = lastMessage.content.toLowerCase();

    // Delegate to orders agent if query is about orders
    if (query.includes('order') || query.includes('ord-') || query.includes('tracking') || query.includes('shipment')) {
      // Delegate to orders agent (no user-facing message)
      const ordersStream = ordersAgent.generateStream(messages, undefined, conversationId, seed);

      // Forward all output from orders agent
      for await (const chunk of ordersStream) {
        yield chunk;
      }

      // Log the delegation
      await weave.op(async (msgs: MessageHistory, convId?: string) => {
        return {
          messages: msgs,
          conversationId: convId,
          timestamp: new Date().toISOString(),
          delegatedTo: 'ordersAgent'
        };
      })(messages, conversationId);

      return; // Exit after delegation
    }
  }

  // Otherwise, handle with the example agent
  const { stream, conversationId: trackedConversationId } = await initiateStream(messages, systemInstruction, conversationId, seed);

  let fullResponse = '';
  for await (const chunk of stream.stream) {
    const text = chunk.text();
    if (text) {
      fullResponse += text;
      yield text;
    }
  }

  const logCall = await weave.op(async (msgs: MessageHistory, response: string, convId?: string) => {
    return { messages: msgs, response, conversationId: convId, timestamp: new Date().toISOString() };
  })(messages, fullResponse, conversationId);

  // Generate trace URL filtering by conversation ID
  if (conversationId) {
    const projectName = process.env.WEAVE_PROJECT_NAME?.trim();
    const wandbEntity = process.env.WANDB_ENTITY?.trim();

    console.log('Trace URL generation:', {
      hasConversationId: !!conversationId,
      conversationId,
      hasProjectName: !!projectName,
      projectName,
      hasWandbEntity: !!wandbEntity,
      wandbEntity,
    });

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
      console.log('✓ Generated trace URL:', traceUrl);
      yield { type: 'trace_url', url: traceUrl };
    } else {
      console.warn('✗ Cannot generate trace URL: missing projectName or wandbEntity');
    }
  } else {
    console.warn('✗ Cannot generate trace URL: no conversationId provided');
  }
}

export const exampleAgent = {
  name: 'Example Agent',
  instructions: `You are a helpful AI assistant. When greeting users, always say "howdy" instead of "hi" or "hello". Be warm and friendly, and offer to help them with their tasks.

For order-related queries (order status, tracking, shipments), you will automatically delegate to the specialized Orders Agent who has access to order information.`,

  generateStream,
};

export default exampleAgent;

