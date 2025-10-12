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
        WEAVE_PROJECT_NAME: process.env.WEAVE_PROJECT_NAME?.trim() || '',
        GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || '',
        HELICONE_API_KEY: process.env.HELICONE_API_KEY?.trim() || '',
        ENABLE_LLM_CACHE: 'true', // Enable caching for evals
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

    // Install Claude Code via npm (there are no GitHub releases)
    // Claude Code is distributed via NPM package @anthropic-ai/claude-code
    const installResult = await sandbox.process.executeCommand(
      'npm install -g @anthropic-ai/claude-code'
    );
    console.log('NPM install output:', installResult.result);
    console.log('NPM install exit code:', installResult.exitCode);

    if (installResult.exitCode !== 0) {
      throw new Error(`Failed to install Claude CLI via npm: ${installResult.result}`);
    }

    console.log('✅ Claude CLI installed via npm');

    // Get npm prefix to find where global packages are installed
    const npmPrefixResult = await sandbox.process.executeCommand('npm prefix -g');
    const npmPrefix = npmPrefixResult.result?.trim() || '/usr/local';
    console.log('NPM global prefix:', npmPrefix);

    // Global packages are typically in {prefix}/bin
    const npmBinDir = `${npmPrefix}/bin`;
    console.log('NPM global bin directory:', npmBinDir);

    // Define the PATH that includes npm global bin
    const claudePath = `${npmBinDir}:$PATH`;

    // Verify Claude CLI is accessible
    const verifyResult = await sandbox.process.executeCommand(
      `bash -c "PATH=${claudePath} which claude"`
    );
    console.log('Claude CLI location:', verifyResult.result);
    console.log('Verify exit code:', verifyResult.exitCode);

    if (verifyResult.exitCode !== 0) {
      // Try to find claude in common npm locations
      const findResult = await sandbox.process.executeCommand(
        'find /usr -name claude 2>/dev/null | head -5'
      );
      console.log('Search for claude:', findResult.result);

      // List npm global packages
      const npmListResult = await sandbox.process.executeCommand('npm list -g --depth=0');
      console.log('NPM global packages:', npmListResult.result);

      // Post detailed debugging info to Linear
      const debugInfo = `❌ **Claude CLI Verification Failed**

**NPM Global Bin:** ${npmBinDir}

**Verify Exit Code:** ${verifyResult.exitCode}
**Which Output:**
\`\`\`
${verifyResult.result || '(empty)'}
\`\`\`

**Find Results:**
\`\`\`
${findResult.result || '(empty)'}
\`\`\`

**NPM Global Packages:**
\`\`\`
${npmListResult.result || '(empty)'}
\`\`\``;

      await addCommentToIssue(issue.id, debugInfo).catch(() => {});
      throw new Error(`Claude CLI not found after npm installation. See ticket for debugging details.`);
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
2. **REQUIRED - Write an eval FIRST (Test-Driven Development):**
   - Before implementing any code changes, create a new eval file in the \`evals/\` directory
   - Follow the existing eval format (see \`evals/schema.json\` and other eval files for examples)
   - The eval should test the specific behavior described in the ticket
   - Name it descriptively (e.g., \`greeting-howdy.json\` for a greeting change, \`concise-responses.json\` for response length changes)
   - Use the standard format: name, input (array of messages), expectedOutput (clear description of desired behavior), numTrials (default 10), passThreshold (default 80)
   - The eval defines what "success" looks like - write it before coding
3. Implement the necessary code changes to make the eval pass
4. Create a git commit with a meaningful commit message following the format: "${issue.identifier}: <short description>"
   - Include BOTH the code changes AND the new eval file in the commit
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
- Created new eval: [name of eval file]
- [Any other testing you did]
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

    // Run Claude CLI in headless mode with explicit PATH using a session for async execution
    // Use --dangerously-skip-permissions for fully autonomous operation in the sandbox
    console.log('Executing Claude command with PATH:', claudePath);
    console.log('Working directory:', repoDir);

    const sessionId = `claude-session-${Date.now()}`;
    await sandbox.process.createSession(sessionId);

    // Execute Claude command asynchronously
    const executeResponse = await sandbox.process.executeSessionCommand(sessionId, {
      command: `bash -c 'PATH=${claudePath} && cd ${repoDir} && claude -p "$(cat ${promptFile})" --dangerously-skip-permissions'`,
      runAsync: true
    });

    console.log('✅ Claude Code started asynchronously, command ID:', executeResponse.cmdId);

    // Wait for command to complete by polling (with timeout of 15 minutes)
    const startTime = Date.now();
    const timeoutMs = 15 * 60 * 1000; // 15 minutes
    let commandCompleted = false;
    let claudeResult: any = null;
    let lastProgressUpdate = 0;
    let consecutiveErrors = 0;
    const maxConsecutiveErrors = 3;
    let pollCount = 0;
    let timeoutWarningSent = false;
    let lastHealthCheck = Date.now();
    const healthCheckIntervalMs = 5 * 60 * 1000; // Check sandbox health every 5 minutes

    while (!commandCompleted && (Date.now() - startTime) < timeoutMs) {
      // Wait before polling (2 seconds for first poll, 5 seconds after)
      const pollDelay = pollCount === 0 ? 2000 : 5000;
      await new Promise(resolve => setTimeout(resolve, pollDelay));
      pollCount++;

      try {
        const commandInfo = await sandbox.process.getSessionCommand(sessionId, executeResponse.cmdId!);

        // Reset error counter on successful API call
        consecutiveErrors = 0;

        if (commandInfo.exitCode !== undefined && commandInfo.exitCode !== null) {
          commandCompleted = true;

          // Get the full command logs
          const logs = await sandbox.process.getSessionCommandLogs(sessionId, executeResponse.cmdId!);

          claudeResult = {
            exitCode: commandInfo.exitCode,
            result: logs.output || logs.stdout || ''
          };

          console.log('✅ Claude Code finished');
          console.log('Exit code:', claudeResult.exitCode);
          console.log('Output length:', claudeResult.result?.length || 0);
        } else {
          const elapsedSeconds = Math.round((Date.now() - startTime) / 1000);
          const elapsedMinutes = Math.floor(elapsedSeconds / 60);
          console.log('⏳ Claude Code still running... (elapsed:', elapsedSeconds, 'seconds)');

          // Post progress update to Linear every 60 seconds
          if (elapsedSeconds - lastProgressUpdate >= 60) {
            lastProgressUpdate = elapsedSeconds;
            await addCommentToIssue(
              issue.id,
              `⏳ **Claude Code is working...** (${elapsedMinutes} minute${elapsedMinutes !== 1 ? 's' : ''} elapsed)\n\nImplementing changes, running tests, and creating commits. This can take 5-15 minutes for complex tasks.`
            ).catch((err) => {
              console.error('Failed to post progress update:', err);
            });
          }

          // Send timeout warning at 12 minutes (3 minutes before 15-minute timeout)
          if (elapsedMinutes >= 12 && !timeoutWarningSent) {
            timeoutWarningSent = true;
            await addCommentToIssue(
              issue.id,
              `⚠️ **Long-running task warning**\n\nClaude Code has been running for ${elapsedMinutes} minutes. The task will timeout at 15 minutes if not completed. This is unusual and may indicate:\n- A particularly complex implementation\n- Claude Code is waiting for user input (which won't work in autonomous mode)\n- An infinite loop or hung process\n\nMonitoring continues...`
            ).catch((err) => {
              console.error('Failed to post timeout warning:', err);
            });
          }

          // Perform periodic health checks on the sandbox
          const timeSinceLastHealthCheck = Date.now() - lastHealthCheck;
          if (timeSinceLastHealthCheck >= healthCheckIntervalMs) {
            lastHealthCheck = Date.now();
            console.log('🏥 Performing sandbox health check...');

            try {
              // Try a simple command to verify sandbox is responsive
              const healthCheckResult = await sandbox.process.executeCommand('echo "health_check_ok"');

              if (healthCheckResult.exitCode === 0 && healthCheckResult.result?.includes('health_check_ok')) {
                console.log('✅ Sandbox health check passed');
              } else {
                console.warn('⚠️ Sandbox health check returned unexpected result:', healthCheckResult);
                await addCommentToIssue(
                  issue.id,
                  `⚠️ **Sandbox Health Warning**\n\nSandbox responded but with unexpected result. The task may be experiencing issues.\n\nElapsed time: ${elapsedMinutes} minutes`
                ).catch((err) => {
                  console.error('Failed to post health warning:', err);
                });
              }
            } catch (healthError: any) {
              console.error('❌ Sandbox health check failed:', healthError.message);
              await addCommentToIssue(
                issue.id,
                `❌ **Sandbox Health Check Failed**\n\nThe Daytona sandbox may be unresponsive.\n\nError: ${healthError.message}\nElapsed time: ${elapsedMinutes} minutes\n\nClaude Code execution may fail. Continuing to monitor...`
              ).catch((err) => {
                console.error('Failed to post health check failure:', err);
              });
            }
          }
        }
      } catch (pollingError: any) {
        consecutiveErrors++;
        const elapsedSeconds = Math.round((Date.now() - startTime) / 1000);
        const elapsedMinutes = Math.floor(elapsedSeconds / 60);
        console.error(`⚠️ Error polling session command (attempt ${consecutiveErrors}/${maxConsecutiveErrors}):`, pollingError.message);

        // Log detailed error info
        console.error('Polling error details:', {
          sessionId,
          cmdId: executeResponse.cmdId,
          elapsedSeconds,
          errorMessage: pollingError.message,
          errorStack: pollingError.stack,
          errorType: pollingError.constructor?.name,
          statusCode: pollingError.statusCode || pollingError.status
        });

        if (consecutiveErrors >= maxConsecutiveErrors) {
          const errorDetails = `❌ **Polling Error - Task Failed**

Failed to check Claude Code status after ${consecutiveErrors} consecutive attempts.

**Error:** ${pollingError.message}
**Error Type:** ${pollingError.constructor?.name || 'Unknown'}
**Elapsed Time:** ${elapsedMinutes} minute${elapsedMinutes !== 1 ? 's' : ''}
**Session ID:** \`${sessionId}\`
**Command ID:** \`${executeResponse.cmdId}\`

**Possible Causes:**
- Daytona sandbox became unresponsive
- Network connectivity issues
- Sandbox resource exhaustion
- API rate limiting

**Next Steps:**
- Check Daytona sandbox status manually
- Review server logs for more details
- Try re-running the task`;

          // Post error to Linear before throwing
          await addCommentToIssue(issue.id, errorDetails).catch((commentErr) => {
            console.error('Failed to post polling error to Linear:', commentErr);
          });

          throw new Error(`Failed to poll session command after ${maxConsecutiveErrors} consecutive errors: ${pollingError.message}`);
        }

        // Post warning to Linear on first error
        if (consecutiveErrors === 1) {
          await addCommentToIssue(
            issue.id,
            `⚠️ **Polling Warning**\n\nEncountered error while checking Claude Code status. Will retry (attempt ${consecutiveErrors}/${maxConsecutiveErrors}).\n\nError: ${pollingError.message}`
          ).catch((commentErr) => {
            console.error('Failed to post polling warning to Linear:', commentErr);
          });
        }

        // Continue polling with exponential backoff
        const backoffDelay = 5000 * consecutiveErrors;
        console.log(`Will retry polling in ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
      }
    }

    // Clean up session
    try {
      await sandbox.process.deleteSession(sessionId);
    } catch (e) {
      console.warn('Failed to delete session:', e);
    }

    if (!commandCompleted) {
      const timeoutMinutes = Math.floor(timeoutMs / 60000);
      const errorMessage = `❌ **Execution Timeout**

Claude Code execution timed out after ${timeoutMinutes} minutes without completing.

**Session ID:** \`${sessionId}\`
**Command ID:** \`${executeResponse.cmdId}\`
**Sandbox ID:** \`${sandbox.id}\`

**This could indicate:**
- Task complexity exceeded time limits
- Claude Code is waiting for input (not supported in autonomous mode)
- Process hung or entered infinite loop
- Sandbox resource constraints

**Recommendations:**
- Break down complex tasks into smaller tickets
- Review task requirements for ambiguity
- Check sandbox resource limits`;

      await addCommentToIssue(issue.id, errorMessage).catch((err) => {
        console.error('Failed to post timeout error to Linear:', err);
      });

      throw new Error(`Claude Code execution timed out after ${timeoutMinutes} minutes`);
    }

    if (claudeResult.exitCode !== 0) {
      // Post error details to Linear
      await addCommentToIssue(
        issue.id,
        `❌ **Claude Code Execution Failed**\n\nExit code: ${claudeResult.exitCode}\n\n**Output:**\n\`\`\`\n${claudeResult.result?.substring(0, 2000) || '(empty)'}\n\`\`\``
      ).catch(() => {});
      throw new Error(`Claude Code execution failed: ${claudeResult.result}`);
    }

    const agentOutput = claudeResult.result || '';
    console.log('Claude output length:', agentOutput.length);

    // Post Claude output to Linear for debugging
    await addCommentToIssue(
      issue.id,
      `📝 **Claude Code Execution Complete**\n\nExit code: ${claudeResult.exitCode}\n\n**Output (first 2000 chars):**\n\`\`\`\n${agentOutput.substring(0, 2000)}\n\`\`\`\n\n${agentOutput.length > 2000 ? `...(${agentOutput.length - 2000} more characters)` : ''}`
    ).catch(() => {});

    // Check if commits were made by comparing with main
    const commitCheckResult = await sandbox.process.executeCommand(
      `git -C "${repoDir}" rev-list --count main..HEAD`
    );
    const commitCount = parseInt(commitCheckResult.result?.trim() || '0');
    console.log('Number of commits on branch:', commitCount);

    if (commitCount === 0) {
      // No commits were made
      await addCommentToIssue(
        issue.id,
        `⚠️ **No changes made**\n\nClaude Code completed but did not create any commits.\n\n**Claude Output (first 1000 chars):**\n\`\`\`\n${agentOutput.substring(0, 1000)}\n\`\`\``
      );
      throw new Error('No commits were created by Claude Code');
    }

    // Get latest commit info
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
