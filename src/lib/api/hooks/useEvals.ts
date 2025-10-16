import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client';
import { EvalWithFilename, EvalResult } from '@/lib/types/evals';

interface EvalsListResponse {
  evals: EvalWithFilename[];
}

interface EvalsResultsResponse {
  hasResults: boolean;
  runUrl?: string;
  status?: string;
  createdAt?: string;
  results?: EvalResult[];
  message?: string;
  error?: string;
}

/**
 * Hook to fetch the list of evals from the filesystem
 */
export function useEvalsList() {
  return useQuery({
    queryKey: ['evals', 'list'],
    queryFn: () => apiFetch<EvalsListResponse>('/api/evals/list'),
  });
}

/**
 * Hook to fetch CI results for a specific branch
 */
export function useEvalsResults(branch: string) {
  return useQuery({
    queryKey: ['evals', 'results', branch],
    queryFn: () =>
      apiFetch<EvalsResultsResponse>('/api/evals/results', {
        params: { branch },
      }),
    // Only fetch if we have a branch
    enabled: !!branch,
  });
}

