import {
  calculateThreeScenarios,
  evaluateHardFilters,
  validateSearchCriteria,
  type PropertyRecord,
  type SearchApiRequest,
  type SearchApiResponse,
  type SearchErrorCode,
  type SearchListingStatusSummary,
  type SearchSessionStats,
} from '@homescope/shared';
import { deduplicateProperties } from './deduplicator';
import {
  GeminiSearchClient,
  type GeminiSearchClientOptions,
} from './gemini-search-client';
import { verifyListingStatusesForProperties } from './listing-status';
import { normalizeSearchCandidate } from './normalizer';
import { planSearchQueries } from './query-planner';

export interface SearchPipelineDependencies {
  apiKey?: string | null;
  searchFetchFn?: typeof fetch;
  statusFetchFn?: typeof fetch;
  searchTimeoutMs?: number;
  statusTimeoutMs?: number;
  cacheTtlMs?: number;
}

function createEmptyListingStatusSummary(): SearchListingStatusSummary {
  return {
    activeConfirmed: 0,
    searchVisibleUnverified: 0,
    linkBroken: 0,
    delisted: 0,
    unknown: 0,
  };
}

function summarizeListingStatuses(
  properties: PropertyRecord[],
): SearchListingStatusSummary {
  const summary = createEmptyListingStatusSummary();
  for (const prop of properties) {
    switch (prop.listingStatus) {
      case 'active_confirmed':
        summary.activeConfirmed += 1;
        break;
      case 'search_visible_unverified':
      case 'listed_in_search_unverified':
        summary.searchVisibleUnverified += 1;
        break;
      case 'link_broken':
      case 'page_invalid':
        summary.linkBroken += 1;
        break;
      case 'delisted':
        summary.delisted += 1;
        break;
      default:
        summary.unknown += 1;
        break;
    }
  }
  return summary;
}

function computeStats(params: {
  totalRawCandidates: number;
  filteredUnverifiedUrlCount: number;
  properties: PropertyRecord[];
  criteria: SearchApiRequest['criteria'];
}): SearchSessionStats {
  const { totalRawCandidates, filteredUnverifiedUrlCount, properties, criteria } = params;

  let passedHardFilterCount = 0;
  let excludedHardFilterCount = 0;
  let overBudgetCount = 0;
  let insufficientDataCount = 0;
  let suspectedDuplicateCount = 0;

  for (const prop of properties) {
    if (prop.dedupeStatus === 'suspected_duplicate') {
      suspectedDuplicateCount += 1;
    }

    const scenarios = calculateThreeScenarios(prop, criteria);
    const primaryTotalCostWan = scenarios.conservative.totalCostWan;
    const hardFilter = evaluateHardFilters(prop, criteria, primaryTotalCostWan);

    if (hardFilter.passed) {
      passedHardFilterCount += 1;
    } else {
      excludedHardFilterCount += 1;
    }

    if (scenarios.conservative.alertLevel === 'over_budget') {
      overBudgetCount += 1;
    }

    const hasMissingCoreData =
      hardFilter.uncertainChecks.length > 0 ||
      prop.askingPriceWan.primary === null ||
      (prop.missingFields?.length ?? 0) >= 4;
    if (hasMissingCoreData) {
      insufficientDataCount += 1;
    }
  }

  return {
    totalRawCandidates,
    filteredUnverifiedUrlCount,
    mergedUniqueCount: properties.length,
    passedHardFilterCount,
    excludedHardFilterCount,
    overBudgetCount,
    insufficientDataCount,
    suspectedDuplicateCount,
    listingStatusSummary: summarizeListingStatuses(properties),
  };
}

function createEmptyStats(): SearchSessionStats {
  return {
    totalRawCandidates: 0,
    filteredUnverifiedUrlCount: 0,
    mergedUniqueCount: 0,
    passedHardFilterCount: 0,
    excludedHardFilterCount: 0,
    overBudgetCount: 0,
    insufficientDataCount: 0,
    suspectedDuplicateCount: 0,
    listingStatusSummary: createEmptyListingStatusSummary(),
  };
}

function generateSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `search-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `search-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function runPropertySearchPipeline(
  request: SearchApiRequest,
  deps?: SearchPipelineDependencies,
): Promise<SearchApiResponse> {
  const sessionId = generateSessionId();
  const searchedAt = new Date().toISOString();

  // 1. 條件驗證（防止無效條件浪費 API 額度）
  const validation = validateSearchCriteria(request.criteria);
  if (!validation.valid) {
    return {
      mode: 'error',
      sessionId,
      searchedAt,
      completedAt: new Date().toISOString(),
      cached: false,
      strategies: [],
      properties: [],
      stats: createEmptyStats(),
      notice: `搜尋條件驗證未通過：${validation.errorList.join('；')}`,
      errorCode: 'INVALID_CRITERIA',
    };
  }

  // Step 1 & 2：先產出多組互補搜尋策略（即使無金鑰也讓使用者清楚看到系統如何拆解多組查詢）
  const strategies = planSearchQueries(request.criteria, {
    maxQueries: request.maxQueries,
  });

  // 檢查 GEMINI_API_KEY（核心真實性原則：未設定時誠實回傳 demo_no_key，絕不假裝即時網路搜尋結果）
  const resolvedApiKey =
    deps?.apiKey !== undefined
      ? deps.apiKey
      : process.env.GEMINI_API_KEY ?? null;

  if (!resolvedApiKey || !resolvedApiKey.trim()) {
    return {
      mode: 'demo_no_key',
      sessionId,
      searchedAt,
      completedAt: new Date().toISOString(),
      cached: false,
      strategies,
      properties: [],
      stats: createEmptyStats(),
      notice:
        '尚未設定 GEMINI_API_KEY，因此無法執行即時公開房源網路搜尋。請透過 Cursor Secrets 設定頁填入 GEMINI_API_KEY（由 Google AI Studio 免費申請），設定完成並重新發佈後即可啟用真實房源搜尋；本機預覽仍可切換至「Phase 1 邊界測試假資料」檢視試算邏輯。',
      errorCode: 'MISSING_API_KEY',
    };
  }

  // Step 3：執行 Gemini + Google Search Grounding 多組查詢
  const clientOptions: GeminiSearchClientOptions = {
    apiKey: resolvedApiKey.trim(),
    timeoutMs: deps?.searchTimeoutMs,
    cacheTtlMs: deps?.cacheTtlMs,
    fetchFn: deps?.searchFetchFn,
  };
  const client = new GeminiSearchClient(clientOptions);

  const rawCandidates = [];
  let filteredUnverifiedUrlCount = 0;
  let allFromCache = strategies.length > 0;
  const queryErrors: Array<{ code: SearchErrorCode; message: string }> = [];

  // 循序執行以保護 Google AI Studio Free Tier RPM 上限，遇到 429 立即中止剩餘查詢
  for (const strategy of strategies) {
    const { result, fromCache } = await client.executeStrategy(
      strategy,
      request.criteria,
    );
    if (!fromCache) {
      allFromCache = false;
    }
    filteredUnverifiedUrlCount += result.filteredUnverifiedCount;
    if (result.error) {
      queryErrors.push(result.error);
      if (result.error.code === 'RATE_LIMITED') {
        break;
      }
      continue;
    }
    rawCandidates.push(...result.candidates);
  }

  // 若全部查詢皆失敗且無任何候選，回傳明確繁中錯誤訊息
  if (rawCandidates.length === 0 && queryErrors.length > 0) {
    const primaryError = queryErrors[0];
    return {
      mode: 'error',
      sessionId,
      searchedAt,
      completedAt: new Date().toISOString(),
      cached: false,
      strategies,
      properties: [],
      stats: {
        ...createEmptyStats(),
        filteredUnverifiedUrlCount,
      },
      notice: primaryError.message,
      errorCode: primaryError.code,
    };
  }

  // Step 4：欄位標準化與缺值保護
  const normalized = rawCandidates.map((candidate) =>
    normalizeSearchCandidate(candidate),
  );

  // Step 5：跨平台去重與合併（不確定者標記 suspected_duplicate）
  const deduped = deduplicateProperties(normalized);

  // Step 6：輕量刊登狀態查核（禮貌、有限並發、短逾時）
  const verified = await verifyListingStatusesForProperties(deduped, {
    enabled: request.checkListingStatus !== false,
    timeoutMs: deps?.statusTimeoutMs,
    fetchFn: deps?.statusFetchFn,
  });

  const stats = computeStats({
    totalRawCandidates: rawCandidates.length,
    filteredUnverifiedUrlCount,
    properties: verified,
    criteria: request.criteria,
  });

  // 誠實回報查無足夠物件或部分失敗原因（核心規則 8、10）
  let notice: string | null = null;
  if (verified.length === 0) {
    notice =
      '本次已執行多組台灣公開房源平台查詢，但未檢索到具可驗證原始網址的符合條件物件。系統嚴守真實性與硬性條件原則，不降標也不捏造房源；建議適度調整行政區、坪數或總預算上限後再試。';
  } else if (stats.passedHardFilterCount === 0) {
    notice = `本次共取得 ${verified.length} 筆可驗證來源房源，但全數未通過您的硬性條件（其中超預算 ${stats.overBudgetCount} 筆），系統不降標湊數；您仍可在「硬性淘汰」分頁檢視淘汰原因。`;
  } else if (queryErrors.length > 0) {
    notice = `部分搜尋策略暫時受限（${queryErrors[0].message}），以下僅顯示已成功驗證來源之 ${verified.length} 筆房源。`;
  }

  return {
    mode: 'live_gemini_grounding',
    sessionId,
    searchedAt,
    completedAt: new Date().toISOString(),
    cached: allFromCache,
    strategies,
    properties: verified,
    stats,
    notice,
  };
}
