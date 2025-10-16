# React Query Refactoring Summary

## Overview
Successfully refactored the application to use **TanStack Query (React Query)** for server state management, replacing manual `fetch` calls with a more robust, declarative approach.

## Changes Made

### 1. Package Dependencies
- **Added**: `@tanstack/react-query@^5.61.7` to `package.json`

### 2. Query Client Setup
- **Created**: `src/components/providers/QueryProvider.tsx`
  - Configured `QueryClient` with sensible defaults:
    - 5-minute stale time
    - 10-minute garbage collection time
    - Disabled refetch on window focus
    - Single retry on failure
  
- **Updated**: `src/app/layout.tsx`
  - Wrapped application with `QueryProvider`
  - All child components now have access to React Query

### 3. API Client Infrastructure
- **Created**: `src/lib/api/client.ts`
  - Centralized API fetch utility with:
    - Type-safe request/response handling
    - Query parameter serialization
    - Custom `ApiError` class for error handling
    - Consistent error handling across all API calls

### 4. Custom React Query Hooks

#### Created `src/lib/api/hooks/useGitBranch.ts`
- Hook: `useGitBranch()`
- Endpoint: `/api/git/branch`
- Features: No retry on git operations

#### Created `src/lib/api/hooks/useScenarios.ts`
- Hook: `useScenarios({ includeMocks?: boolean })`
- Endpoint: `/api/scenarios`
- Features: Optional mocks inclusion via query params
- Types: Exports `Scenario` and `ScenarioWithMocks` interfaces

#### Created `src/lib/api/hooks/useEvals.ts`
- Hooks:
  - `useEvalsList()` - Fetches eval definitions from filesystem
  - `useEvalsResults(branch: string)` - Fetches CI results for a branch
- Endpoints: `/api/evals/list` and `/api/evals/results`
- Features: Results query only enabled when branch is provided

#### Created `src/lib/api/hooks/index.ts`
- Central export point for all API hooks and types

### 5. Component Refactoring

#### `src/app/page.tsx`
**Before:**
```typescript
const [branch, setBranch] = useState<string>('');
const [loading, setLoading] = useState(true);

useEffect(() => {
  const fetchBranch = async () => {
    setLoading(true);
    try {
      const branchResponse = await fetch('/api/git/branch');
      const branchData = await branchResponse.json();
      if (branchData.branch) {
        setBranch(branchData.branch);
      }
    } catch (error) {
      console.error('Error fetching branch:', error);
    } finally {
      setLoading(false);
    }
  };
  fetchBranch();
}, []);
```

**After:**
```typescript
const { data: branchData, isLoading } = useGitBranch();
const branch = branchData?.branch || '';
```

#### `src/components/Scenarios.tsx`
**Before:**
```typescript
const [scenarios, setScenarios] = useState<ScenarioWithMocks[]>([]);
const [loading, setLoading] = useState(true);

useEffect(() => {
  const loadScenarios = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/scenarios?includeMocks=true');
      const data = await response.json();
      setScenarios(data.scenarios || []);
    } catch (error) {
      console.error('Error loading scenarios:', error);
    } finally {
      setLoading(false);
    }
  };
  loadScenarios();
}, []);
```

**After:**
```typescript
const { data, isLoading } = useScenarios({ includeMocks: true });
const scenarios = useMemo(() => (data?.scenarios || []) as ScenarioWithMocks[], [data?.scenarios]);
```

#### `src/components/Evals.tsx`
**Before:**
```typescript
const [evals, setEvals] = useState<EvalWithFilename[]>([]);
const [ciResults, setCiResults] = useState<CIResults | null>(null);
const [scenarios, setScenarios] = useState<Scenario[]>([]);
const [loading, setLoading] = useState(true);

const loadData = useCallback(async (branchName: string) => {
  if (!branchName) return;
  setLoading(true);
  try {
    const evalsResponse = await fetch('/api/evals/list');
    const evalsData = await evalsResponse.json();
    setEvals(evalsData.evals || []);
    
    const resultsResponse = await fetch(`/api/evals/results?branch=${branchName}`);
    const resultsData = await resultsResponse.json();
    setCiResults(resultsData);
    
    const scenariosResponse = await fetch('/api/scenarios');
    const scenariosData = await scenariosResponse.json();
    setScenarios(scenariosData.scenarios || []);
  } catch (error) {
    console.error('Error loading data:', error);
  } finally {
    setLoading(false);
  }
}, []);

useEffect(() => {
  if (branch) {
    loadData(branch);
  }
}, [branch, loadData]);
```

**After:**
```typescript
const { data: evalsData, isLoading: isLoadingEvals } = useEvalsList();
const { data: resultsData, isLoading: isLoadingResults } = useEvalsResults(branch);
const { data: scenariosData, isLoading: isLoadingScenarios } = useScenarios();

const evals = useMemo(() => evalsData?.evals || [], [evalsData?.evals]);
const ciResults = resultsData || null;
const scenarios = useMemo(() => (scenariosData?.scenarios || []) as Scenario[], [scenariosData?.scenarios]);
const loading = isLoadingEvals || isLoadingResults || isLoadingScenarios;
```

#### `src/components/AgentChat.tsx`
**Before:**
```typescript
const [scenarios, setScenarios] = useState<Scenario[]>([]);

useEffect(() => {
  const fetchScenarios = async () => {
    try {
      const response = await fetch('/api/scenarios');
      const data = await response.json();
      if (data.scenarios) {
        setScenarios(data.scenarios);
      }
    } catch (error) {
      console.error('Failed to fetch scenarios:', error);
    }
  };
  fetchScenarios();
}, []);
```

**After:**
```typescript
const { data: scenariosData } = useScenarios();
const scenarios = (scenariosData?.scenarios || []) as Scenario[];
```

## Benefits

### 1. **Automatic Caching**
- React Query automatically caches API responses
- Reduces unnecessary network requests
- Improves application performance

### 2. **Loading & Error States**
- Built-in loading states (`isLoading`, `isFetching`)
- Automatic error handling
- No more manual state management

### 3. **Background Refetching**
- Configurable stale time and cache invalidation
- Automatic background updates
- Fresh data without user intervention

### 4. **Developer Experience**
- Less boilerplate code
- Type-safe API calls
- Cleaner component code
- Centralized API logic

### 5. **Performance Optimization**
- Parallel requests handled automatically
- Request deduplication
- Smart refetching strategies
- Memory-efficient garbage collection

### 6. **Code Reduction**
Reduced code by approximately **60%** in data fetching logic:
- No manual `useState` for data/loading/error
- No manual `useEffect` for fetching
- No manual error handling in components

## File Structure

```
src/
├── components/
│   └── providers/
│       └── QueryProvider.tsx          # React Query setup
├── lib/
│   └── api/
│       ├── client.ts                  # Base API client
│       └── hooks/
│           ├── index.ts               # Hook exports
│           ├── useGitBranch.ts        # Git branch hook
│           ├── useScenarios.ts        # Scenarios hook
│           └── useEvals.ts            # Evals hooks
```

## Testing
- ✅ Build passes successfully
- ✅ No TypeScript errors
- ✅ No ESLint errors
- ✅ All components refactored

## Future Enhancements

1. **Add React Query Devtools** (for development)
   ```typescript
   import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
   ```

2. **Implement Mutations** for POST/PUT/DELETE operations
   - Use `useMutation` for creating/updating evals
   - Optimistic updates for better UX

3. **Add Query Invalidation** strategies
   - Invalidate cache on mutations
   - Smart refetching on user actions

4. **Add Prefetching** for better UX
   - Prefetch data on hover/navigation
   - Reduce perceived loading time

5. **Error Boundaries** for better error handling
   - Global error handling
   - Retry mechanisms

## Migration Notes

- All fetch calls replaced with React Query hooks
- No breaking changes to component APIs
- Backward compatible with existing code
- `useMemo` added where needed to prevent unnecessary re-renders

