import { LinearIssueData } from './linear-client';
import { addCommentToIssue } from './linear-client';

// Daytona SDK types (basic types since daytona-sdk might not have full TS support yet)
interface DaytonaConfig {
  apiKey: string;
  baseUrl?: string;
}

interface CreateSandboxParams {
  language?: string;
  repository?: string;
  branch?: string;
  env?: Record<string, string>;
}

interface Sandbox {
  id: string;
  status: string;
  url?: string;
}

// Mock Daytona client until we verify the actual SDK API
class DaytonaClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: DaytonaConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || 'https://api.daytona.io';
  }

  async createSandbox(params: CreateSandboxParams): Promise<Sandbox> {
    // TODO: Replace with actual Daytona SDK once we verify the API
    console.log('🏗️ Creating Daytona sandbox with params:', params);

    // For now, return a mock sandbox
    // In production, this would call the actual Daytona API
    return {
      id: `sandbox-${Date.now()}`,
      status: 'creating',
      url: 'https://sandbox.daytona.io/mock',
    };
  }

  async getSandbox(id: string): Promise<Sandbox> {
    console.log('📊 Checking sandbox status:', id);
    return {
      id,
      status: 'ready',
      url: 'https://sandbox.daytona.io/mock',
    };
  }

  async executeCommand(sandboxId: string, command: string): Promise<string> {
    console.log(`🔧 Executing in sandbox ${sandboxId}:`, command);
    return 'Command output...';
  }

  async deleteSandbox(id: string): Promise<void> {
    console.log('🗑️ Deleting sandbox:', id);
  }
}

// Initialize Daytona client
const daytonaClient = new DaytonaClient({
  apiKey: process.env.DAYTONA_API_KEY || '',
  baseUrl: process.env.DAYTONA_BASE_URL,
});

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
    // Step 1: Create sandbox
    const sandbox = await daytonaClient.createSandbox({
      language: 'typescript', // Adjust based on your project
      repository: process.env.GIT_REPO_URL,
      branch: issue.branchName,
      env: {
        GITHUB_TOKEN: process.env.GITHUB_TOKEN || '',
        LINEAR_ISSUE_ID: issue.id,
        LINEAR_ISSUE_TITLE: issue.title,
        WEAVE_TRACE_URL: weaveTraceUrl || '',
      },
    });

    console.log('✅ Sandbox created:', sandbox.id);

    await addCommentToIssue(
      issue.id,
      `✅ Development environment ready!\n\nDaytona Sandbox ID: \`${sandbox.id}\`\n\nStarting work...`
    );

    // Step 2: Wait for sandbox to be ready
    let retries = 0;
    const maxRetries = 30;
    while (retries < maxRetries) {
      const status = await daytonaClient.getSandbox(sandbox.id);
      if (status.status === 'ready') {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 2000));
      retries++;
    }

    // Step 3: Clone repository and checkout branch
    await daytonaClient.executeCommand(
      sandbox.id,
      `git clone ${process.env.GIT_REPO_URL} /workspace && cd /workspace && git checkout ${issue.branchName} || git checkout -b ${issue.branchName}`
    );

    console.log('📦 Repository cloned and branch checked out');

    // Step 4: Install dependencies
    await daytonaClient.executeCommand(
      sandbox.id,
      'cd /workspace && npm install'
    );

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
    const sandbox = await daytonaClient.createSandbox({
      language: 'typescript',
    });
    console.log('✅ Daytona connection successful, sandbox:', sandbox.id);

    // Clean up test sandbox
    await daytonaClient.deleteSandbox(sandbox.id);
    return true;
  } catch (error) {
    console.error('❌ Daytona connection failed:', error);
    return false;
  }
}
