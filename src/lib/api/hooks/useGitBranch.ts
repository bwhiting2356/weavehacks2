import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client';

interface GitBranchResponse {
  branch: string;
  error?: string;
}

/**
 * Hook to fetch the current git branch
 */
export function useGitBranch() {
  return useQuery({
    queryKey: ['git', 'branch'],
    queryFn: () => apiFetch<GitBranchResponse>('/api/git/branch'),
    // Don't retry on failure for git operations
    retry: false,
  });
}

