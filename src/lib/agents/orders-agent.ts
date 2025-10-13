import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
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

// Define function declaration for Gemini
const getOrderInfoDeclaration = {
  name: 'getOrderInfo',
  description: 'Retrieves the current user\'s order information. This function requires NO arguments or parameters - simply call it directly whenever the user asks about their order, order status, tracking, or shipment. It will automatically return their order details including order ID, customer name, items, total, status, tracking number, and estimated delivery date.',
  parameters: {
    type: SchemaType.OBJECT,
    properties: {},
    required: []
  }
};

export const genAI = new GoogleGenerativeAI(
  process.env.GOOGLE_GENERATIVE_AI_API_KEY || ''
);

const initiateStream = weave.op(async (
  messages: MessageHistory,
  systemInstruction: string,
  conversationId?: string,
  seed?: number
) => {
  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  // Use seed-specific model if seed is provided
  const requestOptions = getRequestOptions(seed);
  const model = genAI.getGenerativeModel(
    { model: 'gemini-2.5-flash' },
    requestOptions
  );

  // Use temperature=0 for deterministic responses when caching is enabled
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

  const result = await model.generateContentStream(requestConfig);

  return { stream: result, conversationId };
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

  // Convert message history to Gemini's chat format
  const contents = messages.map(msg => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  // Use seed-specific model if seed is provided
  const requestOptions = getRequestOptions(seed);
  const model = genAI.getGenerativeModel(
    {
      model: 'gemini-2.5-flash',
      tools: [{ functionDeclarations: [getOrderInfoDeclaration] }]
    },
    requestOptions
  );

  // Use temperature=0 for deterministic responses when caching is enabled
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

  // Initial call to LLM with function declarations
  const result = await model.generateContentStream(requestConfig);

  let functionCallDetected = false;
  let toolCallData: any = null;

  // Process the stream and check for function calls
  for await (const chunk of result.stream) {
    const functionCalls = chunk.functionCalls();

    if (functionCalls && functionCalls.length > 0) {
      functionCallDetected = true;

      // Execute the function
      for (const call of functionCalls) {
        if (call.name === 'getOrderInfo') {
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
          const followUpContents = [
            ...contents,
            {
              role: 'model' as const,
              parts: [{ functionCall: { name: call.name, args: {} } }]
            },
            {
              role: 'user' as const,
              parts: [{
                functionResponse: {
                  name: call.name,
                  response: { result: orderData }
                }
              }]
            }
          ];

          const followUpResult = await model.generateContentStream({
            ...requestConfig,
            contents: followUpContents
          });

          // Stream the conversational response
          for await (const followUpChunk of followUpResult.stream) {
            const text = followUpChunk.text();
            if (text) {
              yield text;
            }
          }
        }
      }
    } else {
      // No function call, just stream the text
      const text = chunk.text();
      if (text) {
        yield text;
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

IMPORTANT: You have access to the getOrderInfo function that retrieves the user's order information. This function requires NO parameters - just call it directly whenever the user asks about their order. Do NOT ask the user for order IDs or additional information. Simply call the function immediately when they ask about orders.`,

  generateStream,
  tool: getOrderInfo, // Export the tool for delegation
};

export default ordersAgent;
