#!/usr/bin/env tsx

// Load environment variables BEFORE any other imports
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../.env') });

async function main() {
  console.log('🔍 Testing Linear-Daytona Integration Flow...\n');

  try {
    // Import after env is loaded
    const { getIssueById, addCommentToIssue } = await import('../src/lib/integrations/linear-client');
    const { createSandboxAndExecute } = await import('../src/lib/integrations/daytona-client');

    // Get issue ID from command line args
    const issueId = process.argv[2];

    if (!issueId) {
      console.error('❌ Please provide a Linear issue ID as an argument');
      console.log('Usage: tsx scripts/test-integration-flow.ts <issue-id>');
      process.exit(1);
    }

    console.log(`📋 Fetching issue: ${issueId}...\n`);

    // Fetch issue details
    const issue = await getIssueById(issueId);

    if (!issue) {
      console.error('❌ Issue not found');
      process.exit(1);
    }

    console.log('✅ Issue fetched successfully:');
    console.log('  - Title:', issue.title);
    console.log('  - Identifier:', issue.identifier);
    console.log('  - Branch:', issue.branchName);
    console.log('  - Assignee:', issue.assigneeName || 'Unassigned');
    console.log('');

    // Post a test comment
    console.log('💬 Posting test comment to Linear...');
    await addCommentToIssue(issue.id, '🧪 **Test run started**\n\nTesting the integration flow...');
    console.log('✅ Comment posted\n');

    // Test the full sandbox execution
    console.log('🚀 Starting sandbox creation and execution...\n');
    await createSandboxAndExecute({
      issue,
      weaveTraceUrl: null,
    });

    console.log('\n✅ Integration flow completed successfully!');

  } catch (error: any) {
    console.error('\n❌ Error during integration test:', error);
    console.error('Error message:', error.message);
    if (error.stack) {
      console.error('Stack trace:', error.stack);
    }
    process.exit(1);
  }
}

main();
