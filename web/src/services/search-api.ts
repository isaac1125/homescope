import type { SearchApiRequest, SearchApiResponse } from '@homescope/shared';

export interface SearchHealthStatus {
  service: string;
  configured: boolean;
  mode: 'live_gemini_grounding' | 'demo_no_key';
  checkedAt: string;
}

export async function fetchSearchHealth(): Promise<SearchHealthStatus | null> {
  try {
    const res = await fetch('/api/search', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as SearchHealthStatus;
  } catch {
    return null;
  }
}

export async function requestLivePropertySearch(
  payload: SearchApiRequest,
): Promise<SearchApiResponse> {
  const response = await fetch('/api/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as SearchApiResponse | null;
  if (data && typeof data.mode === 'string') {
    return data;
  }

  return {
    mode: 'error',
    sessionId: `client-err-${Date.now()}`,
    searchedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    cached: false,
    strategies: [],
    properties: [],
    stats: {
      totalRawCandidates: 0,
      filteredUnverifiedUrlCount: 0,
      mergedUniqueCount: 0,
      passedHardFilterCount: 0,
      excludedHardFilterCount: 0,
      overBudgetCount: 0,
      insufficientDataCount: 0,
      suspectedDuplicateCount: 0,
      listingStatusSummary: {
        activeConfirmed: 0,
        searchVisibleUnverified: 0,
        linkBroken: 0,
        delisted: 0,
        unknown: 0,
      },
    },
    notice: `搜尋服務回應異常（HTTP ${response.status}），請稍後再試。`,
    errorCode: 'UPSTREAM_ERROR',
  };
}
