import { Agent, tool, run, user, assistant } from '@openai/agents';
import * as weave from 'weave';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { MessageHistory } from '../types/messages';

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

// Define the getOrderInfo tool using OpenAI Agents SDK
const getOrderInfoTool = tool({
  name: 'getOrderInfo',
  description: 'Retrieves the current user\'s order information. This function requires NO arguments or parameters - simply call it directly whenever the user asks about their order, order status, tracking, or shipment. It will automatically return their order details including order ID, customer name, items, total, status, tracking number, and estimated delivery date.',
  parameters: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  execute: async () => {
    const result = await getOrderInfo();
    return JSON.stringify(result);
  },
});

// Create the Orders Agent using OpenAI Agents SDK
const ordersAgentInstance = new Agent({
  name: 'Orders Agent',
  model: 'gpt-4o-mini',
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
  tools: [getOrderInfoTool],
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
  // Set scenario if provided
  if (scenario) {
    setScenario(scenario);
  }

  // Get the last user message
  const lastUserMessage = messages[messages.length - 1];
  if (!lastUserMessage || lastUserMessage.role !== 'user') {
    throw new Error('Last message must be from user');
  }

  // Override instructions if provided
  if (instructions) {
    ordersAgentInstance.instructions = instructions;
  }

  // Use temperature=0 for deterministic responses when caching is enabled
  const temperature = process.env.ENABLE_LLM_CACHE === 'true' ? 0 : 1;

  // Build message history for the agent using helper functions
  const agentInput = messages.map(msg => 
    msg.role === 'user' ? user(msg.content) : assistant(msg.content)
  );

  // Run the agent with streaming
  const result = await run(ordersAgentInstance, agentInput, {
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
      } else if (event.name === 'tool_output') {
        // Tool call completed
        const item = event.item;
        if (item.type === 'tool_call_output_item') {
          const toolCall = item.rawItem;
          const output = item.output;
          
          // Only process function calls (not computer calls)
          if (toolCall.type === 'function_call_result' && 'name' in toolCall) {
            const toolName = (toolCall as any).name;
            toolCallsDetected.push({
              tool_name: toolName,
              result: output,
            });
            
            // If it's the getOrderInfo tool, emit a special event
            if (toolName === 'getOrderInfo') {
              // Parse the JSON output
              let parsedOutput = output;
              try {
                if (typeof output === 'string') {
                  parsedOutput = JSON.parse(output);
                }
              } catch (e) {
                // If parsing fails, use output as is
              }
              
              yield {
                type: 'tool_call',
                name: 'getOrderInfo',
                data: parsedOutput,
              };
            }
          }
        }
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
  instructions: ordersAgentInstance.instructions,
  generateStream,
  agent: ordersAgentInstance, // Export the agent instance for handoffs
  tool: getOrderInfo, // Export the tool for delegation
};

export default ordersAgent;
