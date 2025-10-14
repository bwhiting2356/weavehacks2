import { Agent, handoff, run, user, assistant } from '@openai/agents';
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

// Create a handoff to the orders agent
const ordersHandoff = handoff(ordersAgent.agent, {
  toolDescriptionOverride: 'Transfer to the Orders Agent for order-related queries, tracking, and shipment information',
});

// Create the Example Agent using OpenAI Agents SDK with handoff support
const exampleAgentInstance = new Agent({
  name: 'Example Agent',
  model: 'gpt-4o-mini',
  instructions: `You are a helpful AI assistant.

For greetings and casual conversation, respond warmly and offer to help.
For factual questions, provide brief, direct answers without unnecessary greetings, follow-up questions, or excessive detail. Keep answers concise - one or two sentences maximum unless more detail is explicitly requested.
When providing population or statistical information, distinguish between different measurement scales if relevant (e.g., city proper vs. metropolitan area).
Be technically precise: React is a library, not a framework. Vue.js is a framework. Distinguish between related concepts (e.g., Docker images vs containers).

For order-related queries (order status, tracking, shipments), you should transfer the conversation to the specialized Orders Agent who has access to order information.`,
  handoffs: [ordersHandoff],
});

// Helper to extract text from agent output
function extractTextFromOutput(output: any[]): string {
  let text = '';
  for (const item of output) {
    if (item.type === 'text') {
      text += item.text;
    } else if (item.type === 'output_text') {
      text += item.text;
    }
  }
  return text;
}

// Wrapper function to maintain compatibility with existing streaming interface
async function* generateStream(
  messages: MessageHistory,
  instructions?: string,
  conversationId?: string,
  seed?: number,
  scenario?: string
): AsyncGenerator<string | { type: 'trace_url' | 'tool_call', url?: string, name?: string, data?: any }> {
  // Get the last user message
  const lastUserMessage = messages[messages.length - 1];
  if (!lastUserMessage || lastUserMessage.role !== 'user') {
    throw new Error('Last message must be from user');
  }

  // Override instructions if provided
  if (instructions) {
    exampleAgentInstance.instructions = instructions;
  }

  // Use temperature=0 for deterministic responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  // Check if this is an orders-related query and delegate to orders agent
  const query = lastUserMessage.content.toLowerCase();
  if (query.includes('order') || query.includes('ord-') || query.includes('tracking') || query.includes('shipment')) {
    // Delegate to orders agent (no user-facing message)
    const ordersStream = ordersAgent.generateStream(messages, undefined, conversationId, seed, scenario);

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

  // Otherwise, handle with the example agent
  // Build message history for the agent using helper functions
  const agentInput = messages.map(msg => 
    msg.role === 'user' ? user(msg.content) : assistant(msg.content)
  );

  const result = await run(exampleAgentInstance, agentInput, {
    stream: true,
  });

  let fullResponse = '';
  let toolCallsDetected: any[] = [];
  let currentTextChunk = '';

  // Process the streaming result
  for await (const event of result) {
    if (event.type === 'run_item_stream_event') {
      if (event.name === 'message_output_created') {
        // Extract text from the message output
        const item = event.item;
        if (item.type === 'message_output_item') {
          const text = extractTextFromOutput(item.rawItem.content);
          if (text !== currentTextChunk) {
            const newText = text.substring(currentTextChunk.length);
            currentTextChunk = text;
            fullResponse += newText;
            yield newText;
          }
        }
      } else if (event.name === 'handoff_occurred') {
        // Agent handoff detected - log it
        console.log('[Agent Handoff] Transferred to another agent');
      }
    }
  }

  // Log the interaction with Weave
  await weave.op(async (msgs: MessageHistory, response: string, convId?: string, tools?: any[]) => {
    return {
      messages: msgs,
      response,
      conversationId: convId,
      toolCalls: tools,
      timestamp: new Date().toISOString()
    };
  })(messages, fullResponse, conversationId, toolCallsDetected);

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
  instructions: exampleAgentInstance.instructions,
  generateStream,
  agent: exampleAgentInstance, // Export the agent instance
};

export default exampleAgent;
