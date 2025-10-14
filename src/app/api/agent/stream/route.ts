import { NextRequest } from 'next/server';
import { z } from 'zod';
import { exampleAgent } from '@/lib/agents/example-agent';
import { initWeave } from '@/lib/config/weave';

export const runtime = 'nodejs'; // Use Node.js runtime for OpenAI Agents SDK compatibility

// Request validation schema
const requestSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty').max(10000, 'Message too long').optional(),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional(),
  conversationId: z.string().optional(),
  scenario: z.string().optional(),
}).refine(
  data => data.message || data.messages,
  { message: 'Either message or messages must be provided' }
);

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
    const body = await request.json();

    // Validate request body
    const validationResult = requestSchema.safeParse(body);
    if (!validationResult.success) {
      return new Response(
        JSON.stringify({
          error: 'Invalid request',
          details: validationResult.error.errors
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const { message, messages, conversationId, scenario } = validationResult.data;

    // Convert single message to message array format if needed
    const messageHistory = messages || [{ role: 'user' as const, content: message! }];

    // Create a ReadableStream for Server-Sent Events
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        try {
          // Stream response from the agent
          let fullContent = '';
          let traceUrl: string | undefined;

          for await (const chunk of exampleAgent.generateStream(messageHistory, undefined, conversationId, undefined, scenario)) {
            // Check if chunk is a special event object
            if (typeof chunk === 'object') {
              if (chunk.type === 'trace_url') {
                traceUrl = chunk.url;
                continue;
              } else if (chunk.type === 'tool_call') {
                // Send tool call event
                const toolCallData = {
                  type: 'tool_call',
                  name: chunk.name,
                  data: chunk.data,
                  conversationId,
                };
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify(toolCallData)}\n\n`)
                );
                continue;
              }
            }

            // Otherwise it's a text chunk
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

          // Send done event with trace URL
          const doneData = {
            type: 'done',
            conversationId,
            traceUrl,
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(doneData)}\n\n`)
          );

          controller.close();
        } catch (error) {
          // Log error for debugging
          console.error('[Stream Error]', error);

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
    // Log error for debugging
    console.error('[API Error]', error);

    return new Response(
      JSON.stringify({
        error: 'Failed to process request',
        message: error instanceof Error ? error.message : 'Unknown error'
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
