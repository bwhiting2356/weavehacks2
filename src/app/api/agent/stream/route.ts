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
          // Stream response from the agent
          let fullContent = '';

          for await (const chunk of exampleAgent.generateStream(message)) {
            fullContent += chunk;

            // Send chunk event
            const chunkData = {
              type: 'text',
              content: fullContent,
              conversationId,
            };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunkData)}\n\n`)
            );
          }

          // Send done event
          const doneData = {
            type: 'done',
            conversationId
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(doneData)}\n\n`)
          );

          controller.close();
        } catch (error) {
          // Send error event
          const errorData = {
            type: 'error',
            error: error instanceof Error ? error.message : 'Unknown error',
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(errorData)}\n\n`)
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
