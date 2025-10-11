import { NextRequest, NextResponse } from 'next/server';
import { getIssueById, addCommentToIssue, extractWeaveTraceUrl } from '@/lib/integrations/linear-client';
import { createSandboxAndExecute } from '@/lib/integrations/daytona-client';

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

    // Only process Issue update events
    if (payload.type !== 'Issue' || payload.action !== 'update') {
      return NextResponse.json({ message: 'Event ignored' });
    }

    // Check if this is an assignment change
    const wasAssigned =
      payload.updatedFrom?.assigneeId !== payload.data.assigneeId &&
      payload.data.assigneeId !== null;

    if (!wasAssigned) {
      return NextResponse.json({ message: 'Not an assignment event' });
    }

    console.log('👤 Issue assigned, fetching details...');

    // Fetch full issue details
    const issue = await getIssueById(payload.data.id);

    if (!issue) {
      return NextResponse.json(
        { error: 'Issue not found' },
        { status: 404 }
      );
    }

    console.log('📋 Issue details:', {
      title: issue.title,
      identifier: issue.identifier,
      assignee: issue.assigneeName,
      branchName: issue.branchName,
    });

    // TODO: Check if assigned to bot user
    // For now, we'll process all assignments for testing
    // if (issue.assigneeId !== process.env.LINEAR_BOT_USER_ID) {
    //   return NextResponse.json({ message: 'Not assigned to bot' });
    // }

    // Extract Weave trace URL if present
    const weaveTraceUrl = extractWeaveTraceUrl(issue.description);

    console.log('🔗 Weave trace:', weaveTraceUrl || 'Not found');

    // Add initial comment to Linear and return immediately
    await addCommentToIssue(
      issue.id,
      '🤖 **Bot activated!** Creating development environment...\n\n' +
      `Branch: \`${issue.branchName}\`\n` +
      (weaveTraceUrl ? `Weave Trace: ${weaveTraceUrl}\n` : '') +
      '\nSandbox creation started. Claude Code will post updates as it works.'
    );

    // Return response immediately
    const response = NextResponse.json({
      message: 'Webhook processed successfully',
      issueId: issue.id,
      identifier: issue.identifier,
    });

    // Trigger Daytona sandbox creation and execution (fire-and-forget)
    // This runs after the response is sent, but may not complete in serverless
    // TODO: Move this to a proper queue system or have sandbox report back
    createSandboxAndExecute({
      issue,
      weaveTraceUrl,
    }).catch(async (error) => {
      console.error('❌ Error in sandbox execution:', error);
      // Try to post error, but might not work in serverless
      try {
        await addCommentToIssue(
          issue.id,
          `❌ **Error during setup:** ${error.message}`
        );
      } catch (e) {
        console.error('Failed to post error comment:', e);
      }
    });

    return response;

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
