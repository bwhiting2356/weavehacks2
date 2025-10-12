import { NextRequest, NextResponse } from 'next/server';
import { addCommentToIssue } from '@/lib/integrations/linear-client';
import { extractLinearIssueId, getIssueByIdentifier } from '@/lib/integrations/linear-client';

// Vercel webhook payload types
interface VercelDeploymentWebhook {
  id: string;
  type: 'deployment' | 'deployment.created' | 'deployment.succeeded' | 'deployment.error';
  createdAt: number;
  payload: {
    deployment: {
      id: string;
      name: string;
      url: string;
      inspectorUrl: string;
      meta?: {
        githubCommitRef?: string;
        githubCommitSha?: string;
        githubCommitMessage?: string;
        githubCommitAuthorName?: string;
      };
      target?: 'production' | 'preview';
      state?: string;
      ready?: number;
    };
    project: {
      id: string;
      name: string;
    };
    user?: {
      id: string;
      username: string;
    };
    team?: {
      id: string;
      slug: string;
    };
  };
}

/**
 * Verify Vercel webhook signature
 */
function verifyVercelWebhook(body: string, signature: string | null): boolean {
  const webhookSecret = process.env.VERCEL_WEBHOOK_SECRET;

  // If no secret configured, skip verification (for testing)
  if (!webhookSecret) {
    console.warn('⚠️ Vercel webhook signature verification disabled - set VERCEL_WEBHOOK_SECRET in production');
    return true;
  }

  if (!signature) {
    return false;
  }

  // Vercel uses HMAC SHA1
  const crypto = require('crypto');
  const hmac = crypto.createHmac('sha1', webhookSecret);
  const digest = hmac.update(body).digest('hex');

  return signature === digest;
}

/**
 * Handle Vercel deployment webhook events
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('x-vercel-signature');

    // Verify webhook signature
    if (!verifyVercelWebhook(body, signature)) {
      console.error('❌ Invalid Vercel webhook signature');
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      );
    }

    const payload: VercelDeploymentWebhook = JSON.parse(body);

    console.log('📥 Vercel webhook received:', {
      type: payload.type,
      deploymentId: payload.payload.deployment.id,
      url: payload.payload.deployment.url,
      target: payload.payload.deployment.target,
      state: payload.payload.deployment.state,
    });

    // Only process preview deployments that are ready
    if (payload.payload.deployment.target !== 'preview') {
      console.log('⏭️ Skipping: not a preview deployment');
      return NextResponse.json({ message: 'Not a preview deployment' });
    }

    // Only process deployment.succeeded events
    if (payload.type !== 'deployment.succeeded') {
      console.log('⏭️ Skipping: deployment not succeeded yet');
      return NextResponse.json({ message: 'Deployment not succeeded' });
    }

    // Extract branch name from the deployment metadata
    const branchName = payload.payload.deployment.meta?.githubCommitRef;

    if (!branchName) {
      console.log('⏭️ No branch name found in deployment metadata');
      return NextResponse.json({ message: 'No branch name' });
    }

    console.log('🔍 Branch name:', branchName);

    // Extract Linear issue identifier from branch name (e.g., WH-123 from brendan/WH-123-feature)
    const issueIdentifier = extractLinearIssueId(branchName);

    if (!issueIdentifier) {
      console.log('⏭️ No Linear issue identifier found in branch name');
      return NextResponse.json({ message: 'No Linear issue identifier in branch' });
    }

    console.log('🎯 Found Linear issue identifier:', issueIdentifier);

    // Get the Linear issue by identifier
    const issue = await getIssueByIdentifier(issueIdentifier);

    if (!issue) {
      console.warn(`⚠️ Linear issue ${issueIdentifier} not found`);
      return NextResponse.json({
        message: 'Issue not found',
        identifier: issueIdentifier
      });
    }

    console.log('✅ Found Linear issue:', issue.identifier);

    // Construct deployment comment
    const deploymentUrl = `https://${payload.payload.deployment.url}`;
    const inspectorUrl = payload.payload.deployment.inspectorUrl;
    const commitMessage = payload.payload.deployment.meta?.githubCommitMessage || 'No commit message';
    const commitSha = payload.payload.deployment.meta?.githubCommitSha?.substring(0, 7) || '';

    const comment = `🚀 **Preview Deployment Ready**

Your changes have been deployed to preview:
- **URL**: ${deploymentUrl}
- **Commit**: \`${commitSha}\` ${commitMessage}
- **Inspect**: ${inspectorUrl}

The latest changes are now live and ready for testing!`;

    // Post comment to Linear
    const success = await addCommentToIssue(issue.id, comment);

    if (!success) {
      console.error('❌ Failed to post comment to Linear');
      return NextResponse.json(
        { error: 'Failed to post comment' },
        { status: 500 }
      );
    }

    console.log('✅ Comment posted to Linear issue');

    return NextResponse.json({
      message: 'Webhook processed successfully',
      issueId: issue.id,
      identifier: issue.identifier,
      deploymentUrl,
    });

  } catch (error) {
    console.error('❌ Error processing Vercel webhook:', error);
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
    service: 'vercel-webhook',
    timestamp: new Date().toISOString(),
  });
}
