import OpenAI from 'openai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { getRequestOptions } from './example-agent';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load mock scenarios from JSON file
let scenarios: Record<string, any> = {};
try {
  const scenariosPath = join(process.cwd(), 'mocks', 'scenarios.json');
  scenarios = JSON.parse(readFileSync(scenariosPath, 'utf-8'));
} catch (error) {
  console.error('Failed to load mock scenarios:', error);
  // Fallback to hard-coded default
  scenarios = {
    default: {
      name: 'Default - Shipped Order',
      description: 'Standard order that has been shipped',
      orders: {
        orderId: 'ORD-12345',
        customer: 'John Doe',
        items: ['Premium Widget', 'Accessory Pack'],
        total: 199.99,
        status: 'shipped',
        orderDate: '2025-10-10',
        trackingNumber: 'TRK987654321',
        estimatedDelivery: '2025-10-15'
      }
    }
  };
}

// Current scenario context (set via setScenario)
let currentScenario = 'default';

// Function to set the active scenario
export function setScenario(scenarioKey: string) {
  if (scenarios[scenarioKey]) {
    currentScenario = scenarioKey;
    console.log(`[Orders Agent] Scenario set to: ${scenarioKey} - ${scenarios[scenarioKey].name}`);
  } else {
    console.warn(`[Orders Agent] Scenario '${scenarioKey}' not found, using default`);
    currentScenario = 'default';
  }
}

// Function to get available scenarios
export function getAvailableScenarios() {
  return Object.entries(scenarios).map(([key, value]) => ({
    key,
    name: value.name,
    description: value.description
  }));
}

// Orders tool - returns order based on current scenario
export const getOrderInfo = weave.op(async (): Promise<any> => {
  const scenario = scenarios[currentScenario] || scenarios.default;
  return scenario.orders;
});

// Define function declaration for OpenAI
const getOrderInfoTool: OpenAI.Chat.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'getOrderInfo',
    description: 'Retrieves the current user\'s order information. This function requires NO arguments or parameters - simply call it directly whenever the user asks about their order, order status, tracking, or shipment. It will automatically return their order details including order ID, customer name, items, total, status, tracking number, and estimated delivery date.',
    parameters: {
      type: 'object',
      properties: {},
      required: []
    }
  }
};

const initiateStream = weave.op(async (
  messages: MessageHistory,
  systemInstruction: string,
  conversationId?: string,
  seed?: number
) => {
  // Convert message history to OpenAI's chat format
  const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemInstruction },
    ...messages,
  ];

  // Use seed-specific client if seed is provided
  const requestOpts = getRequestOptions(seed);
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
    ...(requestOpts || {}),
  });

  // Use temperature=0 for deterministic responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  const stream = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: openaiMessages,
    temperature,
    stream: true,
    tools: [getOrderInfoTool],
    ...(seed !== undefined && { seed }),
  });

  return { stream, conversationId };
});

async function* generateStream(
  messages: MessageHistory,
  instructions?: string,
  conversationId?: string,
  seed?: number,
  scenario?: string
): AsyncGenerator<string | { type: 'trace_url' | 'tool_call', url?: string, name?: string, data?: any }> {
  // Set scenario if provided
  if (scenario) {
    setScenario(scenario);
  }
  const systemInstruction = instructions || ordersAgent.instructions;

  // Convert message history to OpenAI's chat format
  const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemInstruction },
    ...messages,
  ];

  // Use seed-specific client if seed is provided
  const requestOpts = getRequestOptions(seed);
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
    ...(requestOpts || {}),
  });

  // Use temperature=0 for deterministic responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  // Initial call to LLM with function declarations
  const stream = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: openaiMessages,
    temperature,
    stream: true,
    tools: [getOrderInfoTool],
    ...(seed !== undefined && { seed }),
  });

  let functionCallDetected = false;
  let toolCallData: any = null;
  let toolCallId: string | null = null;
  let currentToolCall: { id: string; name: string; arguments: string } | null = null;

  // Process the stream and check for function calls
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;

    // Check for tool calls
    if (delta.tool_calls && delta.tool_calls.length > 0) {
      const toolCall = delta.tool_calls[0];

      if (!currentToolCall) {
        currentToolCall = {
          id: toolCall.id || '',
          name: toolCall.function?.name || '',
          arguments: toolCall.function?.arguments || '',
        };
      } else {
        // Accumulate arguments
        if (toolCall.function?.arguments) {
          currentToolCall.arguments += toolCall.function.arguments;
        }
      }
    }

    // Check for regular content
    const content = delta.content;
    if (content && !functionCallDetected) {
      yield content;
    }
  }

  // If we have a complete tool call, execute it
  if (currentToolCall && currentToolCall.name === 'getOrderInfo') {
    functionCallDetected = true;
    const orderData = await getOrderInfo();
    toolCallData = orderData;

    // Emit tool call event with structured data for UI rendering
    yield {
      type: 'tool_call',
      name: 'getOrderInfo',
      data: orderData
    };

    // Log the tool call
    await weave.op(async (msgs: MessageHistory, data: any, convId?: string) => {
      return {
        messages: msgs,
        orderData: data,
        conversationId: convId,
        timestamp: new Date().toISOString(),
        toolUsed: 'getOrderInfo'
      };
    })(messages, orderData, conversationId);

    // Make second call with function response
    const followUpMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      ...openaiMessages,
      {
        role: 'assistant',
        content: null,
        tool_calls: [{
          id: currentToolCall.id,
          type: 'function',
          function: {
            name: currentToolCall.name,
            arguments: currentToolCall.arguments || '{}',
          }
        }]
      },
      {
        role: 'tool',
        tool_call_id: currentToolCall.id,
        content: JSON.stringify(orderData)
      }
    ];

    const followUpStream = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: followUpMessages,
      temperature,
      stream: true,
      ...(seed !== undefined && { seed }),
    });

    // Stream the conversational response
    for await (const chunk of followUpStream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  }

  // Generate trace URL filtering by conversation ID
  if (conversationId) {
    const projectName = process.env.WEAVE_PROJECT_NAME?.trim();
    const wandbEntity = process.env.WANDB_ENTITY?.trim();

    console.log('[Orders Agent] Trace URL generation:', {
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
      console.log('[Orders Agent] ✓ Generated trace URL:', traceUrl);
      yield { type: 'trace_url', url: traceUrl };
    } else {
      console.warn('[Orders Agent] ✗ Cannot generate trace URL: missing projectName or wandbEntity');
    }
  } else {
    console.warn('[Orders Agent] ✗ Cannot generate trace URL: no conversationId provided');
  }
}

export const ordersAgent = {
  name: 'Orders Agent',
  instructions: `You are a specialized orders management assistant. Your role is to help customers with:
- Looking up order status and details
- Tracking shipments
- Answering questions about specific orders
- Providing order history information

IMPORTANT: You have access to the getOrderInfo function that retrieves the user's order information. This function requires NO parameters - just call it directly whenever the user asks about their order. Do NOT ask the user for order IDs or additional information. Simply call the function immediately when they ask about orders.

TONE AND EMPATHY GUIDELINES:
- When delivering bad news (cancelled orders, delays), always express empathy and acknowledge the inconvenience
- For CANCELLED orders: Apologize for the cancellation, acknowledge the inconvenience, and offer to help place a new order or provide more information
- For DELAYED orders: Apologize for the delay, acknowledge the frustration this may cause, provide the tracking number, and mention the updated estimated delivery date
- For DELIVERED orders: Confirm the delivery and mention when it was delivered (the estimatedDelivery date field represents the actual delivery date for delivered orders)
- For SHIPPED orders: Provide the tracking number and estimated delivery date
- For PENDING orders: Acknowledge the order is being processed and explain that tracking information is not yet available
- Always maintain a warm, supportive tone that shows you care about the customer's experience`,

  generateStream,
  tool: getOrderInfo, // Export the tool for delegation
};

export default ordersAgent;
