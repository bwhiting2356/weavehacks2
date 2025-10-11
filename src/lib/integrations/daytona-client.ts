import { LinearIssueData } from './linear-client';
import { addCommentToIssue } from './linear-client';
import { Daytona } from '@daytonaio/sdk';

if (!process.env.DAYTONA_API_KEY) {
  throw new Error('DAYTONA_API_KEY is required');
}

// Initialize Daytona client
const daytona = new Daytona({ apiKey: process.env.DAYTONA_API_KEY });

interface SandboxExecutionParams {
  issue: LinearIssueData;
  weaveTraceUrl: string | null;
}

/**
 * Create a Daytona sandbox and execute the task
 */
export async function createSandboxAndExecute(params: SandboxExecutionParams) {
  const { issue, weaveTraceUrl } = params;

  console.log('🚀 Starting sandbox creation and execution for:', issue.identifier);

  try {
    // Step 1: Create sandbox using real Daytona SDK
    console.log('🏗️ Creating Daytona sandbox for:', issue.identifier);

    const sandbox = await daytona.create({
      language: 'typescript',
    });

    console.log('✅ Sandbox created:', sandbox.id);

    await addCommentToIssue(
      issue.id,
      `✅ Development environment ready!\n\nDaytona Sandbox ID: \`${sandbox.id}\`\n\nStarting work...`
    );

    // Step 2: Start the sandbox (with 60 second timeout)
    await sandbox.start(60);
    console.log('✅ Sandbox started');

    // Step 3: Clone repository and checkout branch
    const cloneCommand = `git clone ${process.env.GIT_REPO_URL} /workspace && cd /workspace && git checkout ${issue.branchName} || git checkout -b ${issue.branchName}`;
    await sandbox.process.startAndWaitForExit({ command: cloneCommand });
    console.log('📦 Repository cloned and branch checked out');

    // Step 4: Install dependencies
    await sandbox.process.startAndWaitForExit({ command: 'cd /workspace && npm install' });
    console.log('📚 Dependencies installed');

    // Step 5: Generate Claude Code prompt
    const prompt = generateClaudePrompt(issue, weaveTraceUrl);

    console.log('📝 Claude prompt generated');

    // Step 6: Create a startup script that Claude Code will run in the sandbox
    // This script will handle posting updates back to Linear
    const startupScript = `
#!/bin/bash
# This script runs inside the Daytona sandbox

# Post initial update to Linear
curl -X POST https://weavehacks-8mnvwjfl1-brendanawhitings-projects.vercel.app/api/linear/comment \
  -H "Content-Type: application/json" \
  -d '{"issueId": "${issue.id}", "comment": "🤖 **Sandbox ready!** Claude Code is analyzing the codebase..."}'

# TODO: Invoke Claude Code here
# For now, just a placeholder
echo "🤖 Claude Code would run here with the following prompt:"
echo "${prompt}"

# When Claude Code completes, it should post:
# curl -X POST .../api/linear/comment -d '{"issueId": "...", "comment": "✅ Changes committed to branch X"}'
`;

    console.log('📝 Startup script created for sandbox');
    console.log('🤖 Claude Code execution will happen in the sandbox');
    console.log('📋 The sandbox will post updates directly to Linear');

    // TODO: Actually pass this script to Daytona and execute it
    // For now, we just log what would happen
    console.log('Script that would run in sandbox:', startupScript);

    // NOTE: Everything below this point happens INSIDE the Daytona sandbox
    // The sandbox should:
    // 1. Have Claude Code installed
    // 2. Have Linear API credentials (via env vars)
    // 3. Post updates to Linear as it works
    // 4. Clean itself up when done

  } catch (error: any) {
    console.error('❌ Error in sandbox execution:', error);
    throw error;
  }
}

/**
 * Generate Claude Code prompt based on Linear issue
 */
function generateClaudePrompt(issue: LinearIssueData, weaveTraceUrl: string | null): string {
  let prompt = `# Task: ${issue.title}\n\n`;

  if (issue.description) {
    prompt += `## Description\n${issue.description}\n\n`;
  }

  prompt += `## Context\n`;
  prompt += `- Linear Issue: ${issue.url}\n`;
  prompt += `- Issue ID: ${issue.identifier}\n`;
  prompt += `- Branch: ${issue.branchName}\n`;

  if (weaveTraceUrl) {
    prompt += `- Weave Trace: ${weaveTraceUrl}\n`;
    prompt += `\nPlease review the Weave trace for debugging context and error details.\n`;
  }

  prompt += `\n## Instructions\n`;
  prompt += `1. Analyze the codebase to understand the current implementation\n`;
  prompt += `2. Implement the requested changes\n`;
  prompt += `3. Write or update tests as needed\n`;
  prompt += `4. Ensure all tests pass\n`;
  prompt += `5. Commit your changes with a clear commit message\n`;
  prompt += `6. Push to the branch: ${issue.branchName}\n\n`;

  prompt += `## Commit Message Format\n`;
  prompt += `${issue.identifier}: ${issue.title}\n\n`;
  prompt += `[Brief description of changes]\n\n`;
  prompt += `🤖 Generated with Claude Code\n`;

  return prompt;
}

/**
 * Test Daytona connection
 */
export async function testDaytonaConnection(): Promise<boolean> {
  try {
    // Try to create a test sandbox
    const sandbox = await daytona.create({
      language: 'typescript',
    });
    console.log('✅ Daytona connection successful, sandbox:', sandbox.id);

    // Clean up test sandbox
    await sandbox.delete(60);
    return true;
  } catch (error) {
    console.error('❌ Daytona connection failed:', error);
    return false;
  }
}
