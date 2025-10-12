import { LinearIssueData } from './linear-client';
import { addCommentToIssue } from './linear-client';
import { Daytona } from '@daytonaio/sdk';

if (!process.env.DAYTONA_API_KEY) {
  throw new Error('DAYTONA_API_KEY is required');
}

if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error('ANTHROPIC_API_KEY is required for Claude Code');
}

// Initialize Daytona client with trimmed API key
const daytona = new Daytona({ apiKey: process.env.DAYTONA_API_KEY.trim() });

interface SandboxExecutionParams {
  issue: LinearIssueData;
  weaveTraceUrl: string | null;
}

/**
 * Create a Daytona sandbox and execute the task
 */
export async function createSandboxAndExecute(params: SandboxExecutionParams) {
  const { issue, weaveTraceUrl } = params;

  console.log('🚀 Starting execution for:', issue.identifier);

  let sandbox: any = null;

  try {
    if (!process.env.GITHUB_TOKEN) {
      throw new Error('GITHUB_TOKEN is required for git operations');
    }

    if (!process.env.GIT_REPO_URL) {
      throw new Error('GIT_REPO_URL is required');
    }

    const githubToken = process.env.GITHUB_TOKEN.trim();
    const repoUrl = process.env.GIT_REPO_URL.trim();

    // Create sandbox with all necessary environment variables
    sandbox = await daytona.create({
      language: 'typescript',
      envVars: {
        GH_TOKEN: githubToken,
        GITHUB_TOKEN: githubToken,
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
        WANDB_API_KEY: process.env.WANDB_API_KEY || '',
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

    console.log('🤖 Installing Claude Code CLI in sandbox...');

    // Install Claude Code CLI using the official installer
    // The installer adds claude to ~/.local/bin, so we need to ensure that's in PATH
    const installClaudeResult = await sandbox.process.executeCommand(
      `curl -fsSL https://claude.ai/install.sh | bash && echo "export PATH=\$HOME/.local/bin:\$PATH" >> ~/.bashrc`
    );
    console.log('Install output:', installClaudeResult.result);
    console.log('Install exit code:', installClaudeResult.exitCode);

    if (installClaudeResult.exitCode !== 0) {
      console.error('Warning: Failed to install Claude Code CLI:', installClaudeResult.result);
    }

    // Check where claude was installed
    const whereResult = await sandbox.process.executeCommand(
      `bash -c 'export PATH=$HOME/.local/bin:$PATH && which claude'`
    );
    console.log('Claude location:', whereResult.result);

    // Verify installation
    const verifyResult = await sandbox.process.executeCommand(
      `bash -c 'export PATH=$HOME/.local/bin:$PATH && claude --version'`
    );
    console.log('Claude version check (exit code ' + verifyResult.exitCode + '):', verifyResult.result);

    if (verifyResult.exitCode !== 0) {
      throw new Error('Claude CLI not properly installed. Cannot proceed.');
    }

    console.log('✅ Claude Code CLI verified');

    // Configure MCP servers if Weave trace URL is present
    if (weaveTraceUrl && process.env.WANDB_API_KEY) {
      console.log('🔧 Configuring Weave MCP server...');

      const mcpConfig = {
        mcpServers: {
          wandb: {
            type: 'sse',
            url: 'https://mcp.withwandb.com/mcp',
            headers: {
              'Authorization': `Bearer ${process.env.WANDB_API_KEY}`
            }
          }
        }
      };

      const mcpConfigJson = JSON.stringify(mcpConfig, null, 2);
      const createMcpConfigCmd = `cat > "${repoDir}/.mcp.json" << 'MCPEOF'
${mcpConfigJson}
MCPEOF`;

      const mcpConfigResult = await sandbox.process.executeCommand(createMcpConfigCmd);
      if (mcpConfigResult.exitCode !== 0) {
        console.error('Warning: Failed to create MCP config:', mcpConfigResult.result);
      } else {
        console.log('✅ MCP config created');
      }
    }

    console.log('🤖 Starting Claude Code to implement changes...');

    // Build prompt for Claude
    const prompt = `You are working on implementing changes for a Linear ticket.

**Issue Details:**
- ID: ${issue.identifier}
- Title: ${issue.title}
- Description:
${issue.description || 'No description provided'}
- URL: ${issue.url}

**Your Task:**
1. Analyze the ticket requirements
${weaveTraceUrl ? `2. IMPORTANT: Use the Weave MCP tools to fetch trace data from this URL: ${weaveTraceUrl}
   - Available tools: query_weave_traces_tool, count_weave_traces_tool
   - Use these to understand the context and what went wrong` : ''}
3. Implement the necessary code changes to address the ticket
4. Run any necessary builds or tests to verify your changes work
5. Create a git commit with a meaningful commit message following the format: "${issue.identifier}: <short description>"
   - The commit message should explain WHY the changes were made, not just WHAT changed
6. After completing the work, output a PR description in this EXACT format:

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
- Working directory: ${repoDir}
- Branch: ${issue.branchName}
- Git is configured with user "Linear Bot <bot@example.com>"
- Authenticated git remote is already set up
${weaveTraceUrl ? '- Weave MCP server is configured and ready to use' : ''}

Please implement the changes now, then output the PR description in the exact format specified above.`;

    // Escape the prompt for shell (using heredoc to avoid escaping issues)
    const promptFile = `${repoDir}/.claude-prompt.txt`;
    const createPromptCmd = `cat > "${promptFile}" << 'PROMPTEOF'
${prompt}
PROMPTEOF`;

    await sandbox.process.executeCommand(createPromptCmd);

    // Configure git before Claude runs
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.name "Linear Bot"`);
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.email "bot@example.com"`);
    await sandbox.process.executeCommand(`git -C "${repoDir}" remote set-url origin ${authenticatedUrl}`);

    // Run Claude Code CLI in headless mode with proper flags
    // - Use --print for non-interactive mode
    // - Use --permission-mode acceptEdits to auto-accept file changes
    // - Use --output-format json for structured output
    // - Use --allowedTools to permit Read, Write, Edit, Bash
    // Note: We use bash -c and set PATH to ensure claude is found
    const claudeCommand = `bash -c 'export PATH=$HOME/.local/bin:$PATH && cd "${repoDir}" && cat "${promptFile}" | claude --print --permission-mode acceptEdits --output-format json --allowedTools "Read,Write,Edit,Bash"'`;

    console.log('Executing Claude Code in headless mode...');
    const claudeResult = await sandbox.process.executeCommand(
      claudeCommand,
      repoDir,
      undefined, // no extra env vars
      600 // 10 minute timeout in seconds
    );

    console.log('Claude Code finished with exit code:', claudeResult.exitCode);

    if (claudeResult.exitCode !== 0) {
      console.error('Claude Code error output:', claudeResult.result);
      throw new Error(`Claude Code failed with exit code ${claudeResult.exitCode}`);
    }

    // Parse JSON output
    let claudeOutput;
    try {
      claudeOutput = JSON.parse(claudeResult.result);
      console.log('Claude session ID:', claudeOutput.session_id);
      console.log('Duration:', claudeOutput.duration_ms, 'ms');
      console.log('Cost:', claudeOutput.total_cost_usd, 'USD');
    } catch (parseError) {
      console.error('Failed to parse Claude output:', claudeResult.result);
      throw new Error('Failed to parse Claude JSON output');
    }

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
    if (claudeOutput.result) {
      const prMatch = claudeOutput.result.match(/---PR_DESCRIPTION_START---([\s\S]*?)---PR_DESCRIPTION_END---/);
      if (prMatch) {
        prDescription = prMatch[1].trim();
      }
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
