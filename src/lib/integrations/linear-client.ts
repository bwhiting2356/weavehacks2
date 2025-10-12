import { LinearClient } from '@linear/sdk';

function getLinearClient() {
  if (!process.env.LINEAR_API_KEY) {
    throw new Error('LINEAR_API_KEY is required');
  }
  return new LinearClient({
    apiKey: process.env.LINEAR_API_KEY,
  });
}

export const linearClient = process.env.LINEAR_API_KEY
  ? getLinearClient()
  : null as unknown as LinearClient;

export interface LinearIssueData {
  id: string;
  title: string;
  description?: string;
  url: string;
  branchName: string;
  assigneeId?: string;
  assigneeName?: string;
  teamKey: string;
  identifier: string;
  state?: string;
}

/**
 * Fetch issue details from Linear by issue ID
 */
export async function getIssueById(issueId: string): Promise<LinearIssueData | null> {
  try {
    const issue = await linearClient.issue(issueId);

    if (!issue) {
      return null;
    }

    const assignee = await issue.assignee;
    const team = await issue.team;
    const state = await issue.state;

    return {
      id: issue.id,
      title: issue.title,
      description: issue.description || undefined,
      url: issue.url,
      branchName: issue.branchName,
      assigneeId: assignee?.id,
      assigneeName: assignee?.name,
      teamKey: team?.key || '',
      identifier: issue.identifier,
      state: state?.name,
    };
  } catch (error) {
    console.error('Error fetching Linear issue:', error);
    return null;
  }
}

/**
 * Add a comment to a Linear issue
 */
export async function addCommentToIssue(
  issueId: string,
  comment: string
): Promise<boolean> {
  try {
    await linearClient.createComment({
      issueId,
      body: comment,
    });
    return true;
  } catch (error) {
    console.error('Error adding comment to Linear issue:', error);
    return false;
  }
}

/**
 * Get the current authenticated user
 */
export async function getCurrentUser() {
  try {
    const viewer = await linearClient.viewer;
    return {
      id: viewer.id,
      name: viewer.name,
      email: viewer.email,
    };
  } catch (error) {
    console.error('Error fetching Linear user:', error);
    return null;
  }
}

/**
 * Extract Weave trace URL from issue description
 */
export function extractWeaveTraceUrl(description?: string): string | null {
  if (!description) return null;

  const weaveUrlPattern = /https:\/\/wandb\.ai\/[^\/]+\/[^\/]+\/weave\/calls\/[^\s)]+/g;
  const matches = description.match(weaveUrlPattern);

  return matches ? matches[0] : null;
}

/**
 * Update issue status with a state transition
 */
export async function updateIssueState(
  issueId: string,
  stateId: string
): Promise<boolean> {
  try {
    await linearClient.updateIssue(issueId, {
      stateId,
    });
    return true;
  } catch (error) {
    console.error('Error updating Linear issue state:', error);
    return false;
  }
}

/**
 * Extract Linear issue identifier from branch name
 * Supports formats like:
 * - brendan/WH-123-feature -> WH-123
 * - WH-123-feature -> WH-123
 * - feature/WH-123 -> WH-123
 */
export function extractLinearIssueId(branchName: string): string | null {
  // Match pattern: TEAM-NUMBER (e.g., WH-123, ABC-456)
  const match = branchName.match(/([A-Z]+)-(\d+)/);
  return match ? match[0] : null;
}

/**
 * Get issue by identifier (e.g., "WH-123")
 */
export async function getIssueByIdentifier(identifier: string): Promise<LinearIssueData | null> {
  try {
    const issue = await linearClient.issue(identifier);

    if (!issue) {
      return null;
    }

    const assignee = await issue.assignee;
    const team = await issue.team;
    const state = await issue.state;

    return {
      id: issue.id,
      title: issue.title,
      description: issue.description || undefined,
      url: issue.url,
      branchName: issue.branchName,
      assigneeId: assignee?.id,
      assigneeName: assignee?.name,
      teamKey: team?.key || '',
      identifier: issue.identifier,
      state: state?.name,
    };
  } catch (error) {
    console.error('Error fetching Linear issue by identifier:', error);
    return null;
  }
}
