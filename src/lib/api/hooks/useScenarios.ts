import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client';

export interface Scenario {
  key: string;
  name: string;
  description: string;
}

export interface ScenarioWithMocks extends Scenario {
  mocks: Record<string, any>;
}

interface ScenariosResponse {
  scenarios: Scenario[] | ScenarioWithMocks[];
}

interface UseScenariosOptions {
  includeMocks?: boolean;
}

/**
 * Hook to fetch available test scenarios
 */
export function useScenarios(options: UseScenariosOptions = {}) {
  const { includeMocks = false } = options;

  return useQuery({
    queryKey: ['scenarios', { includeMocks }],
    queryFn: () =>
      apiFetch<ScenariosResponse>('/api/scenarios', {
        params: includeMocks ? { includeMocks: true } : {},
      }),
  });
}

