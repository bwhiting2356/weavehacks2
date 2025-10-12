import { NextRequest, NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { getIssueById, addCommentToIssue, extractWeaveTraceUrl } from '@/lib/integrations/linear-client';
import { createSandboxAndExecute } from '@/lib/integrations/daytona-client';

// Configure maximum duration for background tasks (in seconds)
// Sandbox creation, git operations, Claude Code execution, and PR creation can take a while
// Note: Claude Code can easily take 10-15 minutes for complex tasks
export const maxDuration = 300; // 5 minutes - waitUntil extends this for background tasks

// Linear webhook payload types
interface LinearWebhookPayload {
  action: string;
  type: string;
  data: {
    id: string;
    assigneeId?: string;
    [key: string]: any;
  };
  updatedFrom?: {
    assigneeId?: string;
  };
}

/**
 * Verify Linear webhook signature
 */
function verifyWebhookSignature(payload: string, signature: string): boolean {
  // If no webhook secret is configured, skip verification (for testing)
  const webhookSecret = process.env.LINEAR_WEBHOOK_SECRET;
  if (!webhookSecret || webhookSecret === 'will_be_generated') {
    console.warn('⚠️ Webhook signature verification disabled - set LINEAR_WEBHOOK_SECRET in production');
    return true;
  }

  // TODO: Implement HMAC verification once webhook is created
  // const crypto = require('crypto');
  // const hmac = crypto.createHmac('sha256', webhookSecret);
  // const digest = hmac.update(payload).digest('hex');
  // return digest === signature;

  return true;
}

/**
 * Handle Linear webhook events
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('linear-signature') || '';

    // Verify webhook signature
    if (!verifyWebhookSignature(body, signature)) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      );
    }

    const payload: LinearWebhookPayload = JSON.parse(body);

    console.log('📥 Linear webhook received:', {
      action: payload.action,
      type: payload.type,
      issueId: payload.data.id,
    });

    // Only process Issue create events
    if (payload.type !== 'Issue' || payload.action !== 'create') {
      return NextResponse.json({ message: 'Event ignored' });
    }

    // Fetch full issue details
    const issue = await getIssueById(payload.data.id);

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      );
    }

    console.log('✅ Processing new issue:', issue.identifier);

    // Extract Weave trace URL if present
    const weaveTraceUrl = extractWeaveTraceUrl(issue.description);

    // Use Vercel's waitUntil() to run sandbox creation in the background
    // This ensures the work completes even after the response is sent
    waitUntil(
      (async () => {
        try {
          await createSandboxAndExecute({
            issue,
            weaveTraceUrl,
          });
        } catch (error: any) {
          console.error('❌ Error in sandbox execution:', error);
          try {
            await addCommentToIssue(
              issue.id,
              `❌ **Error during setup:** ${error.message}`
            );
          } catch (e) {
            console.error('Failed to post error comment:', e);
          }
        }
      })()
    );

    // Return response immediately
    return NextResponse.json({
      message: 'Webhook processed successfully',
      issueId: issue.id,
      identifier: issue.identifier,
    });

  } catch (error) {
    console.error('Error processing Linear webhook:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Health check endpoint
 */
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'linear-webhook',
    timestamp: new Date().toISOString(),
  });
}
