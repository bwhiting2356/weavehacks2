import { NextRequest } from 'next/server';
import { exampleAgent } from '@/lib/agents/example-agent';
import { initWeave } from '@/lib/config/weave';

export const runtime = 'nodejs'; // Use Node.js runtime for Mastra compatibility

// Initialize Weave once when the route is loaded
let weaveInitialized = false;
const initWeaveOnce = async () => {
  if (!weaveInitialized) {
    await initWeave();
    weaveInitialized = true;
  }
};

export async function POST(request: NextRequest) {
  // Initialize Weave
  await initWeaveOnce();
  try {
    const { message, conversationId } = await request.json();

    // Create a ReadableStream for Server-Sent Events
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        try {
          // Generate response from the agent
          const response = await exampleAgent.generate(message);

          // Send message event
          const messageData = {
            type: 'text',
            content: response.text,
            conversationId,
          };
          controller.enqueue(
            encoder.encode(`event: message\ndata: ${JSON.stringify(messageData)}\n\n`)
          );

          // Send done event
          const doneData = { conversationId };
          controller.enqueue(
            encoder.encode(`event: done\ndata: ${JSON.stringify(doneData)}\n\n`)
          );

          controller.close();
        } catch (error) {
          // Send error event
          const errorData = {
            error: error instanceof Error ? error.message : 'Unknown error',
          };
          controller.enqueue(
            encoder.encode(`event: error\ndata: ${JSON.stringify(errorData)}\n\n`)
          );
          controller.close();
        }
      },
    });

    // Return streaming response
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: 'Failed to process request' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
