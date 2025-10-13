import OpenAI from 'openai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { cacheTrackingFetch } from '../utils/cache-tracking-fetch';
import { ordersAgent } from './orders-agent';

// Create a function to generate request options with seed-based cache key
function getRequestOptions(seed?: number) {
  if (!process.env.HELICONE_API_KEY) return undefined;

  const headers: Record<string, string> = {
    'Helicone-Auth': `Bearer ${process.env.HELICONE_API_KEY}`,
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
    baseURL: 'https://oai.helicone.ai/v1',
    defaultHeaders: headers,
  };
}

// Configure Helicone proxy if enabled (default without seed)
const requestOptions = getRequestOptions();

// Override global fetch if Helicone is enabled for cache tracking
if (process.env.HELICONE_API_KEY && typeof globalThis !== 'undefined') {
  (globalThis as any).fetch = cacheTrackingFetch;
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
  ...(requestOptions || {}),
});

// Export requestOptions and getRequestOptions so other files can use Helicone proxy too
export { requestOptions, getRequestOptions };

const initiateStream = weave.op(async (messages: MessageHistory, systemInstruction: string, conversationId?: string, seed?: number) => {
  // Convert message history to OpenAI's chat format
  const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemInstruction },
    ...messages.map(msg => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    })),
  ];

  // Use seed-specific client if seed is provided for cache differentiation
  const clientToUse = seed !== undefined
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY || '',
        ...(getRequestOptions(seed) || {}),
      })
    : openai;

  // Use temperature=0 for deterministic responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  const stream = await clientToUse.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: openaiMessages,
    temperature,
    stream: true,
    ...(seed !== undefined && { seed }),
  });

  // Return both the result and conversation ID for tracking
  return { stream, conversationId };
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
  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) {
      fullResponse += content;
      yield content;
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
  instructions: `You are a helpful AI assistant.

For greetings and casual conversation, respond warmly and offer to help.
For factual questions, provide brief, direct answers without unnecessary greetings or follow-up questions.
When providing population or statistical information, distinguish between different measurement scales if relevant (e.g., city proper vs. metropolitan area).

For order-related queries (order status, tracking, shipments), you will automatically delegate to the specialized Orders Agent who has access to order information.`,

  generateStream,
};

export default exampleAgent;
