import { LinearIssueData } from './linear-client';
import { addCommentToIssue } from './linear-client';
import { Daytona } from '@daytonaio/sdk';

if (!process.env.DAYTONA_API_KEY) {
  throw new Error('DAYTONA_API_KEY is required');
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

  console.log('🚀 Starting sandbox creation and execution for:', issue.identifier);

  let sandbox: any = null;

  try {
    // Step 1: Create sandbox using real Daytona SDK with necessary env vars
    console.log('🏗️ Step 1: Creating Daytona sandbox for:', issue.identifier);

    if (!process.env.GITHUB_TOKEN) {
      const error = new Error('GITHUB_TOKEN is required for git operations');
      console.error('❌ Missing GITHUB_TOKEN');
      throw error;
    }

    // Trim the token to remove any whitespace or newlines
    const githubToken = process.env.GITHUB_TOKEN.trim();

    console.log('📝 Creating sandbox with Daytona SDK...');
    sandbox = await daytona.create({
      language: 'typescript',
      envVars: {
        GH_TOKEN: githubToken,
        GITHUB_TOKEN: githubToken,
      },
    });

    console.log('✅ Sandbox created successfully:', sandbox.id);

    await addCommentToIssue(
      issue.id,
      '🤖 **Bot activated!** Development environment ready!\n\n' +
      `Branch: \`${issue.branchName}\`\n` +
      `Daytona Sandbox: \`${sandbox.id}\`\n` +
      (weaveTraceUrl ? `Weave Trace: ${weaveTraceUrl}\n` : '') +
      '\nStarting work...'
    );
    console.log('✅ Posted initial comment to Linear');

    // Step 2: Start the sandbox (with 60 second timeout)
    console.log('🚀 Step 2: Starting sandbox...');
    await sandbox.start(60);
    console.log('✅ Sandbox started successfully');

    // Get the working directory
    const workDir = await sandbox.getWorkDir();
    console.log('📁 Sandbox working directory:', workDir);

    // Step 3: Clone repository and checkout branch using GitHub token
    console.log('📦 Step 3: Cloning repository...');
    const repoUrl = process.env.GIT_REPO_URL?.trim();
    if (!repoUrl) {
      const error = new Error('GIT_REPO_URL is required');
      console.error('❌ Missing GIT_REPO_URL');
      throw error;
    }

    // Inject token into URL for authentication
    const authenticatedUrl = repoUrl.replace('https://github.com/', `https://x-access-token:${githubToken}@github.com/`);
    const repoName = repoUrl.split('/').pop()?.replace('.git', '').trim() || 'repo';
    const repoDir = `${workDir}/${repoName}`;

    console.log('DEBUG - repoName bytes:', Buffer.from(repoName).toString('hex'));
    console.log('DEBUG - repoDir bytes:', Buffer.from(repoDir).toString('hex'));

    // Clone the repository (it will use the default repo name)
    console.log('📝 Cloning repository...');
    console.log('Authenticated URL:', authenticatedUrl.replace(githubToken, 'REDACTED'));
    console.log('Working directory:', workDir);
    console.log('Repo name extracted:', repoName);
    console.log('Expected repo directory:', repoDir);
    const cloneResult = await sandbox.process.executeCommand(`sh -c 'cd ${workDir} ; git clone ${authenticatedUrl}'`);
    console.log('Clone result:', cloneResult);

    if (cloneResult.exitCode !== 0) {
      throw new Error(`Git clone failed with exit code ${cloneResult.exitCode}: ${cloneResult.result}`);
    }
    console.log('✅ Repository cloned successfully');

    // Verify the directory was created
    const lsResult = await sandbox.process.executeCommand(`ls -la ${workDir}`);
    console.log('Working directory contents:', lsResult.result);

    // Checkout or create the branch
    console.log('📝 Checking out branch...');
    // First try to checkout existing branch using -C flag to specify directory
    const checkoutResult = await sandbox.process.executeCommand(
      `git -C "${repoDir}" checkout ${issue.branchName}`
    );
    console.log('Checkout result:', checkoutResult);

    // If checkout failed, create new branch
    if (checkoutResult.exitCode !== 0) {
      console.log('Branch does not exist, creating new branch...');
      const createBranchResult = await sandbox.process.executeCommand(
        `git -C "${repoDir}" checkout -b ${issue.branchName}`
      );
      console.log('Create branch result:', createBranchResult);

      if (createBranchResult.exitCode !== 0) {
        throw new Error(`Git checkout -b failed with exit code ${createBranchResult.exitCode}: ${createBranchResult.result}`);
      }
    }
    console.log('✅ Branch checked out successfully');

    // Step 4: Install dependencies
    console.log('📚 Step 4: Installing dependencies...');
    await sandbox.process.executeCommand(`sh -c 'cd ${repoDir} ; npm install'`);
    console.log('✅ Dependencies installed successfully');

    // Step 5: Make a dummy commit with timestamp
    console.log('📝 Step 5: Creating dummy commit with timestamp');

    const timestamp = new Date().toISOString();
    const commitMessage = `${issue.identifier}: Bot test commit\n\nTimestamp: ${timestamp}\n\n🤖 Generated by bot`;

    // Create a unique file with timestamp to ensure there's always something to commit
    const filename = `.bot-commits/${issue.identifier}-${Date.now()}.txt`;
    console.log(`📝 Writing to ${filename}...`);

    // Create .bot-commits directory and add the file
    await sandbox.process.executeCommand(`sh -c 'cd ${repoDir} ; mkdir -p .bot-commits ; echo "Issue: ${issue.identifier}\nTitle: ${issue.title}\nTimestamp: ${timestamp}\nBranch: ${issue.branchName}" > ${filename}'`);
    console.log('✅ Created commit file');

    // Configure git
    console.log('⚙️ Configuring git...');
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.name "Linear Bot"`);
    await sandbox.process.executeCommand(`git -C "${repoDir}" config user.email "bot@example.com"`);

    // Configure git to use the token for push operations
    // Set the remote URL to include the token
    await sandbox.process.executeCommand(`git -C "${repoDir}" remote set-url origin ${authenticatedUrl}`);
    console.log('✅ Git configured successfully with authenticated remote');

    // Stage, commit, and push
    console.log('📝 Staging changes...');
    await sandbox.process.executeCommand(`git -C "${repoDir}" add .bot-commits`);
    console.log('✅ Changes staged');

    console.log('📝 Committing changes...');
    const commitResult = await sandbox.process.executeCommand(`git -C "${repoDir}" commit -m "${commitMessage}"`);
    console.log('Commit result:', commitResult);

    if (commitResult.exitCode !== 0) {
      throw new Error(`Git commit failed with exit code ${commitResult.exitCode}: ${commitResult.result}`);
    }
    console.log('✅ Changes committed successfully');

    // Push to remote (this will need GIT_REPO_URL with auth token)
    console.log('📤 Pushing to remote...');
    const pushResult = await sandbox.process.executeCommand(`git -C "${repoDir}" push origin ${issue.branchName}`);
    console.log('Push result:', pushResult);

    if (pushResult.exitCode !== 0) {
      throw new Error(`Git push failed with exit code ${pushResult.exitCode}: ${pushResult.result}`);
    }
    console.log('✅ Changes pushed to branch successfully');

    await addCommentToIssue(
      issue.id,
      `✅ **Changes committed!**\n\nBranch: \`${issue.branchName}\`\nCommit: Bot test commit\nTimestamp: ${timestamp}\n\nCreating pull request...`
    );

    // Step 6: Create PR using GitHub REST API
    console.log('📋 Step 6: Creating pull request via GitHub API');

    const prTitle = `${issue.identifier}: ${issue.title}`;
    const prBody = `Resolves ${issue.url}\n\nTimestamp: ${timestamp}\n\n🤖 Generated by bot`;

    try {
      // Extract owner and repo from GIT_REPO_URL
      const repoMatch = repoUrl.match(/github\.com\/([^\/]+)\/([^\/\.]+)/);
      if (!repoMatch) {
        throw new Error('Could not parse repository owner and name from GIT_REPO_URL');
      }
      const [, owner, repo] = repoMatch;

      console.log(`Creating PR for ${owner}/${repo}`);

      // Create PR using GitHub REST API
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
    } catch (prError: any) {
      console.error('⚠️ Failed to create PR:', prError);
      await addCommentToIssue(
        issue.id,
        `⚠️ **Changes committed but PR creation failed**\n\nBranch: \`${issue.branchName}\` has been pushed.\n\nYou can manually create a PR from this branch.\n\nError: ${prError.message || 'Unknown error'}`
      );
    }

    // Step 7: Clean up sandbox
    console.log('🧹 Step 7: Cleaning up sandbox');
    await sandbox.delete(60);
    console.log('✅ Sandbox deleted successfully');

  } catch (error: any) {
    console.error('❌ Error in sandbox execution:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name,
    });

    // Try to post error to Linear
    try {
      const errorMessage = error.message || 'Unknown error occurred';
      await addCommentToIssue(
        issue.id,
        `❌ **Bot Error**\n\nSomething went wrong during execution:\n\`\`\`\n${errorMessage}\n\`\`\`\n\nCheck server logs for details.`
      );
    } catch (commentError) {
      console.error('Failed to post error comment to Linear:', commentError);
    }

    throw error;
  } finally {
    // Always clean up sandbox, even if errors occurred
    if (sandbox) {
      try {
        console.log('🧹 Cleaning up sandbox (finally block):', sandbox.id);
        await sandbox.delete(60);
        console.log('✅ Sandbox cleaned up successfully');
      } catch (cleanupError) {
        console.error('⚠️ Failed to clean up sandbox:', cleanupError);
      }
    }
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
