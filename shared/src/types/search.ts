import type { SearchCriteria } from './criteria';
import type { ListingStatus, PropertyRecord } from './property';

export type SearchMode = 'live_gemini_grounding' | 'demo_no_key' | 'error';

export type SearchErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_CRITERIA'
  | 'RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR';

export interface SearchStrategyQuery {
  id: string;
  label: string;
  query: string;
  targetPlatforms: string[];
  areaFocus: string[];
  rationale: string;
}

export interface SearchListingStatusSummary {
  activeConfirmed: number;
  searchVisibleUnverified: number;
  linkBroken: number;
  delisted: number;
  unknown: number;
}

export interface SearchSessionStats {
  totalRawCandidates: number;
  filteredUnverifiedUrlCount: number;
  mergedUniqueCount: number;
  passedHardFilterCount: number;
  excludedHardFilterCount: number;
  overBudgetCount: number;
  insufficientDataCount: number;
  suspectedDuplicateCount: number;
  listingStatusSummary: SearchListingStatusSummary;
}

export interface SearchApiRequest {
  criteria: SearchCriteria;
  maxQueries?: number;
  checkListingStatus?: boolean;
}

export interface SearchApiResponse {
  mode: SearchMode;
  sessionId: string;
  searchedAt: string;
  completedAt: string;
  cached: boolean;
  strategies: SearchStrategyQuery[];
  properties: PropertyRecord[];
  stats: SearchSessionStats;
  notice: string | null;
  errorCode?: SearchErrorCode;
  statusDetailByListing?: Record<ListingStatus, number>;
}
