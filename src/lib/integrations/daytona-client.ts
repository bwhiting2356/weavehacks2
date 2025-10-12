import { LinearIssueData } from './linear-client';
import { addCommentToIssue } from './linear-client';
import { Daytona } from '@daytonaio/sdk';

const daytona = new Daytona({ apiKey: process.env.DAYTONA_API_KEY?.trim() });

interface SandboxExecutionParams {
  issue: LinearIssueData;
  weaveTraceUrl: string | null;
}

/**
 * Create a Daytona sandbox and execute the task
 */
export async function createSandboxAndExecute(params: SandboxExecutionParams) {
  const { issue, weaveTraceUrl } = params;

  let sandbox: any = null;

  try {

    const githubToken = process.env.GITHUB_TOKEN?.trim();
    const repoUrl = process.env.GIT_REPO_URL?.trim();

    if (!githubToken) {
      throw new Error('GITHUB_TOKEN environment variable is not set');
    }

    if (!repoUrl) {
      throw new Error('GIT_REPO_URL environment variable is not set');
    }

    // Create sandbox with GitHub token for git operations, Claude API key, and Wandb API key
    sandbox = await daytona.create({
      language: 'typescript',
      envVars: {
        GH_TOKEN: githubToken,
        GITHUB_TOKEN: githubToken,
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY?.trim() || '',
        WANDB_API_KEY: process.env.WANDB_API_KEY?.trim() || '',
        WANDB_ENTITY: process.env.WANDB_ENTITY?.trim() || '',
      },
    });

    console.log('✅ Sandbox created:', sandbox.id);

    await addCommentToIssue(
      issue.id,
      '🤖 **Bot activated!** Development environment ready!\n\n' +
      `Branch: \`${issue.branchName}\`\n` +
      `Daytona Sandbox: \`${sandbox.id}\`\n` +
      (weaveTraceUrl ? `Weave Trace: ${weaveTraceUrl}\n` : '') +
      '\nClaude Code is now analyzing the ticket and implementing changes...'
    );

    // Start sandbox
    await sandbox.start(60);

    // Get working directory and setup paths
    const workDir = await sandbox.getWorkDir();
    const authenticatedUrl = repoUrl.replace('https://github.com/', `https://x-access-token:${githubToken}@github.com/`);
    const repoName = repoUrl.split('/').pop()?.replace('.git', '').trim() || 'repo';
    const repoDir = `${workDir}/${repoName}`;

    // Clone repository
    const cloneResult = await sandbox.process.executeCommand(`sh -c 'cd ${workDir} ; git clone ${authenticatedUrl}'`);
    if (cloneResult.exitCode !== 0) {
      throw new Error(`Git clone failed: ${cloneResult.result}`);
    }

    // Checkout or create branch
    const checkoutResult = await sandbox.process.executeCommand(
      `git -C "${repoDir}" checkout ${issue.branchName}`
    );

    if (checkoutResult.exitCode !== 0) {
      const createBranchResult = await sandbox.process.executeCommand(
        `git -C "${repoDir}" checkout -b ${issue.branchName}`
      );
      if (createBranchResult.exitCode !== 0) {
        throw new Error(`Git checkout -b failed: ${createBranchResult.result}`);
      }
    }

    // Install dependencies
    await sandbox.process.executeCommand(`sh -c 'cd ${repoDir} ; npm install'`);

    console.log('🤖 Installing Claude CLI...');

    // Test network connectivity first
    const netTest = await sandbox.process.executeCommand('curl -sI https://github.com | head -1');
    console.log('Network test (github.com):', netTest.result);

    // Try to install Claude CLI with retries and fallback methods
    let installResult;

    // Get architecture first
    const arch = await sandbox.process.executeCommand('uname -m');
    const archStr = arch.result?.trim() || 'x86_64';
    console.log('Architecture:', archStr);

    // Method 1: Try direct download of binary from GitHub (most reliable)
    console.log('Attempting direct binary download from GitHub...');
    await sandbox.process.executeCommand('mkdir -p $HOME/.local/bin');

    installResult = await sandbox.process.executeCommand(
      `curl -fsSL --retry 3 --connect-timeout 10 https://github.com/anthropics/claude-cli/releases/latest/download/claude-${archStr}-unknown-linux-gnu -o $HOME/.local/bin/claude && chmod +x $HOME/.local/bin/claude`
    );
    console.log('Direct binary install output:', installResult.result);
    console.log('Direct binary install exit code:', installResult.exitCode);

    // Method 2: curl with retry to install script
    if (installResult.exitCode !== 0) {
      console.log('Direct download failed, trying install script with curl...');
      installResult = await sandbox.process.executeCommand(
        'curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 10 https://claude.ai/install.sh | bash'
      );
      console.log('Curl install output:', installResult.result);
      console.log('Curl install exit code:', installResult.exitCode);
    }

    // Method 3: Try wget if curl failed
    if (installResult.exitCode !== 0) {
      console.log('Curl failed, trying wget...');
      installResult = await sandbox.process.executeCommand(
        'wget -qO- --timeout=10 --tries=3 https://claude.ai/install.sh | bash'
      );
      console.log('Wget install output:', installResult.result);
      console.log('Wget install exit code:', installResult.exitCode);
    }

    if (installResult.exitCode !== 0) {
      throw new Error(`Claude CLI installation failed with all methods: ${installResult.result}`);
    }

    console.log('✅ Claude CLI installed');

    // Define the PATH that includes Claude CLI
    const claudePath = '$HOME/.local/bin:$PATH';

    // List contents of ~/.local/bin to see what was installed
    const listResult = await sandbox.process.executeCommand(
      'ls -la $HOME/.local/bin/ || echo "Directory does not exist"'
    );
    console.log('~/.local/bin contents:', listResult.result);

    // Verify Claude CLI is accessible
    const verifyResult = await sandbox.process.executeCommand(
      `bash -c "PATH=${claudePath} which claude"`
    );
    console.log('Claude CLI location:', verifyResult.result);
    console.log('Verify exit code:', verifyResult.exitCode);

    if (verifyResult.exitCode !== 0) {
      // Try to find claude in other common locations
      const findResult = await sandbox.process.executeCommand(
        'find $HOME -name claude -type f 2>/dev/null || echo "Not found"'
      );
      console.log('Search for claude:', findResult.result);

      // Post detailed debugging info to Linear
      const debugInfo = `❌ **Claude CLI Installation Failed**

**Install Exit Code:** ${installResult.exitCode}
**Install Output:**
\`\`\`
${installResult.result || '(empty)'}
\`\`\`

**~/.local/bin Contents:**
\`\`\`
${listResult.result || '(empty)'}
\`\`\`

**Verify Exit Code:** ${verifyResult.exitCode}
**Which Output:**
\`\`\`
${verifyResult.result || '(empty)'}
\`\`\`

**Find Results:**
\`\`\`
${findResult.result || '(empty)'}
\`\`\``;

      await addCommentToIssue(issue.id, debugInfo).catch(() => {});
      throw new Error(`Claude CLI not found after installation. See ticket for debugging details.`);
    }

    console.log('🤖 Configuring Wandb MCP server...');

    // Configure Wandb MCP server using the hosted HTTP transport
    const mcpConfigResult = await sandbox.process.executeCommand(
      `bash -c "PATH=${claudePath} claude mcp add --transport http wandb https://mcp.withwandb.com/mcp"`
    );
    if (mcpConfigResult.exitCode !== 0) {
      console.warn('⚠️ Warning: Could not configure Wandb MCP server:', mcpConfigResult.result);
      // Don't fail the whole process, just log a warning
    } else {
      console.log('✅ Wandb MCP server configured');
    }

    console.log('🤖 Starting Claude Code to implement changes...');

    // Configure git before Claude runs
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.name "Linear Bot"`);
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.email "bot@example.com"`);
    await sandbox.process.executeCommand(`git -C "${repoDir}" remote set-url origin ${authenticatedUrl}`);

    // Build prompt for Claude - escape for shell
    const promptText = `You are an autonomous coding agent working on implementing changes for a Linear ticket.

**Issue Details:**
- ID: ${issue.identifier}
- Title: ${issue.title}
- Description:
${issue.description || 'No description provided'}
- URL: ${issue.url}
${weaveTraceUrl ? `- Weave Trace: ${weaveTraceUrl}\n` : ''}

**Your Task:**
1. Analyze the ticket requirements
2. Implement the necessary code changes to address the ticket
3. Run any necessary builds or tests to verify your changes work
4. Create a git commit with a meaningful commit message following the format: "${issue.identifier}: <short description>"
   - The commit message should explain WHY the changes were made, not just WHAT changed
5. After completing the work, output a PR description in this EXACT format:

---PR_DESCRIPTION_START---
## Summary
[Brief summary of what you implemented and why]

## Changes Made
- [Key change 1]
- [Key change 2]
- [etc.]

## Testing
[What testing you did, if any]
---PR_DESCRIPTION_END---

**Environment:**
- Working directory: .
- Branch: ${issue.branchName}
- Git is configured with user "Linear Bot <bot@example.com>"
- Authenticated git remote is already set up

**Available MCP Tools:**
You have access to Weights & Biases / Weave MCP tools for querying experiment data and traces:
- query_wandb_tool: Query W&B runs, metrics, and experiments
- query_weave_traces_tool: Analyze LLM traces and evaluations
- count_weave_traces_tool: Count traces and get storage metrics
${weaveTraceUrl ? `\nIf relevant to the task, you can use these tools to query data from the Weave trace mentioned above (entity: ${process.env.WANDB_ENTITY}, project: ${process.env.WEAVE_PROJECT_NAME}).` : ''}

Please implement the changes now, then output the PR description in the exact format specified above.`;

    // Write prompt to file to avoid shell escaping issues
    const promptFile = `/tmp/claude-prompt-${Date.now()}.txt`;
    const writePromptResult = await sandbox.process.executeCommand(
      `cat > ${promptFile} << 'PROMPTEOF'
${promptText}
PROMPTEOF`
    );
    if (writePromptResult.exitCode !== 0) {
      throw new Error(`Failed to write prompt file: ${writePromptResult.result}`);
    }

    // Run Claude CLI in headless mode with explicit PATH
    const claudeResult = await sandbox.process.executeCommand(
      `bash -c 'PATH=$HOME/.local/bin:$PATH && cd ${repoDir} && claude -p "$(cat ${promptFile})" --permission-mode acceptEdits'`
    );

    console.log('✅ Claude Code finished');
    console.log('Exit code:', claudeResult.exitCode);

    if (claudeResult.exitCode !== 0) {
      throw new Error(`Claude Code execution failed: ${claudeResult.result}`);
    }

    const agentOutput = claudeResult.result || '';

    // Check if commits were made
    const gitLogResult = await sandbox.process.executeCommand(
      `git -C "${repoDir}" log --oneline -1`
    );
    console.log('Latest commit:', gitLogResult.result);

    // Push changes
    const pushResult = await sandbox.process.executeCommand(`git -C "${repoDir}" push origin ${issue.branchName}`);
    if (pushResult.exitCode !== 0) {
      throw new Error(`Git push failed: ${pushResult.result}`);
    }

    console.log('✅ Changes pushed to branch');

    // Extract PR description from Claude's output
    let prDescription = '';
    const prMatch = agentOutput.match(/---PR_DESCRIPTION_START---([\s\S]*?)---PR_DESCRIPTION_END---/);
    if (prMatch) {
      prDescription = prMatch[1].trim();
    }

    // Fallback to commit message if no PR description found
    if (!prDescription) {
      const commitMsgResult = await sandbox.process.executeCommand(
        `git -C "${repoDir}" log -1 --pretty=%B`
      );
      prDescription = `## Implementation\n\n${commitMsgResult.result || 'Changes implemented'}`;
    }

    // Get the commit title for PR title (use first line of latest commit)
    const commitTitleResult = await sandbox.process.executeCommand(
      `git -C "${repoDir}" log -1 --pretty=%s`
    );
    const commitTitle = commitTitleResult.result?.trim() || issue.title;

    // Create PR with Claude's generated title and description
    const prTitle = commitTitle.startsWith(issue.identifier) ? commitTitle : `${issue.identifier}: ${commitTitle}`;
    const prBody = `Resolves ${issue.url}

${prDescription}

${weaveTraceUrl ? `---\n\n**Context:** [Weave Trace](${weaveTraceUrl})\n\n` : ''}
🤖 Generated with [Claude Code](https://claude.com/claude-code)`;


    const repoMatch = repoUrl.match(/github\.com\/([^\/]+)\/([^\/\.]+)/);
    if (!repoMatch) {
      throw new Error('Could not parse repository owner and name from GIT_REPO_URL');
    }
    const [, owner, repo] = repoMatch;

    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${githubToken}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: prTitle,
        body: prBody,
        head: issue.branchName,
        base: 'main',
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`GitHub API error (${response.status}): ${errorText}`);
    }

    const prData = await response.json();
    const prUrl = prData.html_url;

    console.log('✅ PR created:', prUrl);

    await addCommentToIssue(
      issue.id,
      `🎉 **Pull request created!**\n\nPR: ${prUrl}\nBranch: \`${issue.branchName}\``
    );

    // Clean up sandbox
    await sandbox.delete(60);
    console.log('✅ Sandbox cleaned up');

  } catch (error: any) {
    console.error('❌ Error:', error.message);

    await addCommentToIssue(
      issue.id,
      `❌ **Bot Error**\n\nSomething went wrong:\n\`\`\`\n${error.message}\n\`\`\``
    ).catch(() => {});

    throw error;
  } finally {
    if (sandbox) {
      try {
        await sandbox.delete(60);
      } catch (cleanupError) {
        console.error('⚠️ Failed to clean up sandbox:', cleanupError);
      }
    }
  }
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
