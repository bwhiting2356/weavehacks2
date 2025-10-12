// Store original fetch before we override it
const originalFetch = globalThis.fetch;

// Global storage for cache status of the last request
let lastCacheStatus: 'HIT' | 'MISS' | 'DISABLED' = 'DISABLED';

export function getLastCacheStatus(): 'HIT' | 'MISS' | 'DISABLED' {
  return lastCacheStatus;
}

export function resetCacheStatus(): void {
  lastCacheStatus = 'DISABLED';
}

// Custom fetch that captures Helicone-Cache header
export async function cacheTrackingFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  // Use original fetch to avoid infinite loop
  const response = await originalFetch(input, init);

  // Capture the Helicone-Cache header
  const cacheHeader = response.headers.get('Helicone-Cache');
  if (cacheHeader === 'HIT' || cacheHeader === 'MISS') {
    lastCacheStatus = cacheHeader;
  } else {
    lastCacheStatus = 'DISABLED';
  }

  return response;
}
