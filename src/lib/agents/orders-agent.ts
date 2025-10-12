import { GoogleGenerativeAI } from '@google/generative-ai';
import * as weave from 'weave';
import type { MessageHistory } from '../types/messages';
import { getRequestOptions } from './example-agent';

// Hard-coded single order response
const MOCK_ORDER = {
  orderId: 'ORD-12345',
  customer: 'John Doe',
  items: ['Premium Widget', 'Accessory Pack'],
  total: 199.99,
  status: 'shipped',
  orderDate: '2025-10-10',
  trackingNumber: 'TRK987654321',
  estimatedDelivery: '2025-10-15'
};

// Orders tool - returns single hard-coded order
export const getOrderInfo = weave.op(async (query: string): Promise<string> => {
  return JSON.stringify(MOCK_ORDER, null, 2);
});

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
  seed?: number
): AsyncGenerator<string | { type: 'trace_url', url: string }> {
  const systemInstruction = instructions || ordersAgent.instructions;

  // First, check if we should use the orders tool
  const lastMessage = messages[messages.length - 1];
  if (lastMessage && lastMessage.role === 'user') {
    const query = lastMessage.content.toLowerCase();

    // If the query is about orders, use the tool directly
    if (query.includes('order') || query.includes('ord-')) {
      const orderInfo = await getOrderInfo(lastMessage.content);

      // Create a response that includes the tool result
      const toolResponse = `Based on the order information:\n\n${orderInfo}\n\nHow can I help you with this order?`;
      yield toolResponse;

      // Log the tool call
      const logCall = await weave.op(async (msgs: MessageHistory, response: string, convId?: string) => {
        return {
          messages: msgs,
          response,
          conversationId: convId,
          timestamp: new Date().toISOString(),
          toolUsed: 'getOrderInfo'
        };
      })(messages, toolResponse, conversationId);

      return;
    }
  }

  // Otherwise, use the LLM
  const { stream, conversationId: trackedConversationId } = await initiateStream(
    messages,
    systemInstruction,
    conversationId,
    seed
  );

  let fullResponse = '';
  for await (const chunk of stream.stream) {
    const text = chunk.text();
    if (text) {
      fullResponse += text;
      yield text;
    }
  }

  const logCall = await weave.op(async (msgs: MessageHistory, response: string, convId?: string) => {
    return {
      messages: msgs,
      response,
      conversationId: convId,
      timestamp: new Date().toISOString()
    };
  })(messages, fullResponse, conversationId);

  // Generate trace URL filtering by conversation ID
  if (conversationId) {
    const projectName = process.env.WEAVE_PROJECT_NAME;
    const wandbEntity = process.env.WANDB_ENTITY;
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
      yield { type: 'trace_url', url: traceUrl };
    }
  }
}

export const ordersAgent = {
  name: 'Orders Agent',
  instructions: `You are a specialized orders management assistant. Your role is to help customers with:
- Looking up order status and details
- Tracking shipments
- Answering questions about specific orders
- Providing order history information

You have access to order information through the getOrderInfo tool. Always be helpful, professional, and clear in your responses. If you need to look up order information, ask for the order ID (ORD-XXX format) or customer name.`,

  generateStream,
  tool: getOrderInfo, // Export the tool for delegation
};

export default ordersAgent;
