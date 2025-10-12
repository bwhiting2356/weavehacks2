import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';
import { EvalResult } from '@/lib/types/evals';
import { execSync } from 'child_process';

interface WorkflowRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
  head_branch: string;
  head_sha: string;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const branch = searchParams.get('branch');

  if (!branch) {
    return NextResponse.json(
      { error: 'Branch parameter is required' },
      { status: 400 }
    );
  }

  try {
    // Get repository info from environment or parse from git remote
    let owner = process.env.GITHUB_OWNER || 'bwhiting2356';
    let repo = process.env.GITHUB_REPO || 'weavehacks2';

    // Try to parse from environment variables set by Vercel or local git
    if (process.env.GIT_REPO_URL) {
      // Parse from GIT_REPO_URL (set in Vercel environment)
      const match = process.env.GIT_REPO_URL.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
      if (match) {
        owner = match[1];
        repo = match[2];
      }
    } else {
      // For local development, try to parse from git remote
      try {
        const remoteUrl = execSync('git config --get remote.origin.url', {
          encoding: 'utf-8'
        }).trim();
        const match = remoteUrl.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
        if (match) {
          owner = match[1];
          repo = match[2].replace(/\.git$/, '');
        }
      } catch (gitError) {
        // If git command fails, use defaults
        console.warn('Unable to parse git remote, using defaults');
      }
    }

    // Fetch workflow runs for the evals workflow
    const workflowsUrl = `https://api.github.com/repos/${owner}/${repo}/actions/workflows`;

    const headers: Record<string, string> = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    // Add token if available
    if (process.env.GITHUB_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    // First, get the workflow ID for evals.yml
    const workflowsResponse = await fetch(workflowsUrl, { headers });
    if (!workflowsResponse.ok) {
      throw new Error(`Failed to fetch workflows: ${workflowsResponse.statusText}`);
    }

    const workflowsData = await workflowsResponse.json();
    const evalsWorkflow = workflowsData.workflows?.find(
      (w: any) => w.path === '.github/workflows/evals.yml'
    );

    if (!evalsWorkflow) {
      return NextResponse.json({
        hasResults: false,
        message: 'Evals workflow not found',
      });
    }

    // Get runs for this workflow filtered by branch
    const runsUrl = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${evalsWorkflow.id}/runs?branch=${branch}&per_page=1`;
    const runsResponse = await fetch(runsUrl, { headers });

    if (!runsResponse.ok) {
      throw new Error(`Failed to fetch runs: ${runsResponse.statusText}`);
    }

    const runsData = await runsResponse.json();
    const runs = runsData.workflow_runs as WorkflowRun[];

    if (!runs || runs.length === 0) {
      return NextResponse.json({
        hasResults: false,
        message: 'No eval runs found for this branch',
      });
    }

    const latestRun = runs[0];

    // Get the jobs for the latest run
    const jobsUrl = `https://api.github.com/repos/${owner}/${repo}/actions/runs/${latestRun.id}/jobs`;
    const jobsResponse = await fetch(jobsUrl, { headers });

    if (!jobsResponse.ok) {
      throw new Error(`Failed to fetch jobs: ${jobsResponse.statusText}`);
    }

    const jobsData = await jobsResponse.json();
    const evalJob = jobsData.jobs?.[0];

    if (!evalJob) {
      return NextResponse.json({
        hasResults: false,
        message: 'No job found for this run',
      });
    }

    // Get the logs for the job
    const logsUrl = `https://api.github.com/repos/${owner}/${repo}/actions/jobs/${evalJob.id}/logs`;
    const logsResponse = await fetch(logsUrl, { headers });

    if (!logsResponse.ok) {
      throw new Error(`Failed to fetch logs: ${logsResponse.statusText}`);
    }

    const logs = await logsResponse.text();

    // Parse the logs to extract eval results
    const results = parseEvalLogs(logs);

    return NextResponse.json({
      hasResults: true,
      runUrl: latestRun.html_url,
      status: latestRun.conclusion || latestRun.status,
      createdAt: latestRun.created_at,
      results,
    });
  } catch (error) {
    console.error('Error fetching eval results:', error);
    return NextResponse.json(
      {
        hasResults: false,
        error: error instanceof Error ? error.message : 'Failed to fetch eval results'
      },
      { status: 500 }
    );
  }
}

function parseEvalLogs(logs: string): EvalResult[] {
  const results: EvalResult[] = [];
  const lines = logs.split('\n');

  let currentEval: string | null = null;
  let currentPassed: boolean | null = null;
  let currentResponse: string | null = null;
  let currentReasoning: string | null = null;
  let currentError: string | null = null;
  let currentExpectedOutput: string = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Look for "Running: <eval name>..."
    const runningMatch = line.match(/Running: (.+?)\.\.\./);
    if (runningMatch) {
      // Save previous eval if exists
      if (currentEval && currentPassed !== null) {
        results.push({
          name: currentEval,
          passed: currentPassed,
          judgeReasoning: currentReasoning || '',
          actualResponse: currentResponse || '',
          expectedOutput: currentExpectedOutput,
          error: currentError || undefined,
        });
      }

      // Start new eval
      currentEval = runningMatch[1];
      currentPassed = null;
      currentResponse = null;
      currentReasoning = null;
      currentError = null;
      currentExpectedOutput = '';
      continue;
    }

    // Look for pass/fail indicators
    if (line.includes('✅ PASSED')) {
      currentPassed = true;
    } else if (line.includes('❌ FAILED')) {
      currentPassed = false;
    }

    // Look for response
    const responseMatch = line.match(/Response: "(.+?)"/);
    if (responseMatch) {
      currentResponse = responseMatch[1];
    }

    // Look for judge reasoning
    const reasoningMatch = line.match(/Judge reasoning: (.+)/);
    if (reasoningMatch) {
      currentReasoning = reasoningMatch[1];
    }

    // Look for error
    const errorMatch = line.match(/Error: (.+)/);
    if (errorMatch && currentEval) {
      currentError = errorMatch[1];
    }
  }

  // Don't forget the last eval
  if (currentEval && currentPassed !== null) {
    results.push({
      name: currentEval,
      passed: currentPassed,
      judgeReasoning: currentReasoning || '',
      actualResponse: currentResponse || '',
      expectedOutput: currentExpectedOutput,
      error: currentError || undefined,
    });
  }

  return results;
}
