import { NextRequest } from 'next/server';
import { z } from 'zod';
import { exampleAgent } from '@/lib/agents/example-agent';
import { initWeave } from '@/lib/config/weave';
import { checkRateLimit } from '@/lib/utils/rate-limit';

export const runtime = 'nodejs'; // Use Node.js runtime for Mastra compatibility

// Request validation schema
const requestSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty').max(10000, 'Message too long'),
  conversationId: z.string().optional(),
});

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

  // Rate limiting (by IP address)
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
  const rateLimitResult = checkRateLimit(ip, { maxRequests: 20, windowMs: 60000 });

  if (!rateLimitResult.success) {
    return new Response(
      JSON.stringify({
        error: 'Rate limit exceeded',
        retryAfter: Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000)
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': '20',
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(rateLimitResult.resetAt),
        },
      }
    );
  }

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

    const { message, conversationId } = validationResult.data;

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
