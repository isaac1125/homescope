import type { BuildingType, SearchCriteria, SearchStrategyQuery } from '@homescope/shared';
import type {
  GroundingSourceChunk,
  RawSearchCandidate,
  SearchQueryExecutionResult,
} from './types';

export const GEMINI_SEARCH_MODEL = 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 18_000;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 分鐘短時快取，保護 Google AI Studio Free Tier 額度
const MAX_CACHE_ENTRIES = 80;

export interface GeminiSearchClientOptions {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  fetchFn?: typeof fetch;
}

interface GeminiGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    groundingMetadata?: {
      groundingChunks?: GeminiGroundingChunk[];
      webSearchQueries?: string[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface CacheEntry {
  expiresAt: number;
  value: SearchQueryExecutionResult;
}

const queryCache = new Map<string, CacheEntry>();

export function clearGeminiSearchCache(): void {
  queryCache.clear();
}

export function normalizeUrlForWhitelist(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    parsed.hash = '';
    // 移除常見追蹤參數以便安全比對，但不改動實體資源參數
    const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
    for (const key of trackingParams) {
      parsed.searchParams.delete(key);
    }
    const normalized = parsed.toString().replace(/\/+$/, '');
    return normalized;
  } catch {
    return null;
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function toFinitePositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return null;
}

function toFiniteNonNegativeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return null;
}

function toNullableBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  return null;
}

function toNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed === '未提供' ||
    trimmed === '無' ||
    trimmed === 'N/A'
  ) {
    return null;
  }
  return trimmed;
}

function toBuildingType(value: unknown): BuildingType | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (text === 'elevator_building' || text.includes('電梯大樓') || text.includes('住宅大樓')) {
    return 'elevator_building';
  }
  if (text === 'mansion' || text.includes('華廈')) {
    return 'mansion';
  }
  if (text === 'apartment' || text.includes('公寓')) {
    return 'apartment';
  }
  if (text === 'townhouse' || text.includes('透天') || text.includes('別墅')) {
    return 'townhouse';
  }
  return null;
}

function toSafePhotoUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const urls: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeUrlForWhitelist(item);
    if (normalized) {
      urls.push(normalized);
    }
  }
  return urls.slice(0, 6);
}

/**
 * 從 Gemini 回覆文字中安全擷取 JSON 陣列（相容 ```json ... ``` 或純 JSON）
 */
export function parseJsonArrayFromModelText(rawText: string): Record<string, unknown>[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateText = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const tryParse = (text: string): Record<string, unknown>[] | null => {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is Record<string, unknown> =>
            typeof item === 'object' && item !== null && !Array.isArray(item),
        );
      }
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { listings?: unknown }).listings)
      ) {
        return (parsed as { listings: unknown[] }).listings.filter(
          (item): item is Record<string, unknown> =>
            typeof item === 'object' && item !== null && !Array.isArray(item),
        );
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(candidateText);
  if (direct) return direct;

  const firstBracket = candidateText.indexOf('[');
  const lastBracket = candidateText.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    const sliced = candidateText.slice(firstBracket, lastBracket + 1);
    const recovered = tryParse(sliced);
    if (recovered) return recovered;
  }

  return [];
}

/**
 * 抽取 Gemini Grounding Metadata 中的真實檢索來源清單
 */
export function extractGroundingChunks(
  response: GeminiGenerateContentResponse,
): GroundingSourceChunk[] {
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const chunks: GroundingSourceChunk[] = [];
  const seen = new Set<string>();

  for (const chunk of rawChunks) {
    const rawUri = chunk.web?.uri;
    if (!rawUri) continue;
    const normalized = normalizeUrlForWhitelist(rawUri);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    chunks.push({
      url: rawUri.trim(),
      title: (chunk.web?.title ?? '').trim(),
      domain: extractDomain(rawUri),
    });
  }
  return chunks;
}

const KNOWN_TW_LISTING_DOMAINS = [
  '591.com.tw',
  'yungching.com.tw',
  'sinyi.com.tw',
  'rakuya.com.tw',
  'housefun.com.tw',
  'hbhousing.com.tw',
  'cthouse.com.tw',
  'etwarm.com.tw',
  'twhg.com.tw',
  'houseprice.tw',
  'leju.com.tw',
];

function isLikelyTaiwanListingChunk(chunk: GroundingSourceChunk): boolean {
  const domain = chunk.domain.toLowerCase();
  const title = chunk.title.toLowerCase();
  if (KNOWN_TW_LISTING_DOMAINS.some((known) => domain.includes(known))) {
    return true;
  }
  if (
    KNOWN_TW_LISTING_DOMAINS.some((known) => title.includes(known)) ||
    /591|永慶|信義房屋|樂屋網|好房網|住商|中信房屋|台灣房屋|東森房屋/.test(chunk.title)
  ) {
    return true;
  }
  return false;
}

/**
 * 強制真實來源白名單驗證（核心規則 1、3、12）：
 * - 任何不在本次 Google Search Grounding chunks 內的 URL 一律拒絕
 * - 嚴禁採納 LLM 自行捏造或憑記憶生成的房源網址
 */
export function filterCandidatesByGroundingWhitelist(params: {
  rawItems: Record<string, unknown>[];
  groundingChunks: GroundingSourceChunk[];
  queryId: string;
  fetchedAt: string;
}): { candidates: RawSearchCandidate[]; filteredUnverifiedCount: number } {
  const { rawItems, groundingChunks, queryId, fetchedAt } = params;

  const whitelistByNormalizedUrl = new Map<string, GroundingSourceChunk>();
  for (const chunk of groundingChunks) {
    const norm = normalizeUrlForWhitelist(chunk.url);
    if (norm) {
      whitelistByNormalizedUrl.set(norm, chunk);
    }
  }

  const candidates: RawSearchCandidate[] = [];
  let filteredUnverifiedCount = 0;
  const matchedChunkUrls = new Set<string>();

  for (const item of rawItems) {
    const rawUrl = toNullableString(item.sourceUrl ?? item.url ?? item.originalUrl);
    if (!rawUrl) {
      filteredUnverifiedCount += 1;
      continue;
    }
    const normalizedItemUrl = normalizeUrlForWhitelist(rawUrl);
    if (!normalizedItemUrl) {
      filteredUnverifiedCount += 1;
      continue;
    }

    const verifiedChunk = whitelistByNormalizedUrl.get(normalizedItemUrl);
    if (!verifiedChunk) {
      // 嚴格規則：來源 URL 不在本次 groundingChunks 白名單內 -> 直接過濾，絕不放行疑似捏造網址
      filteredUnverifiedCount += 1;
      continue;
    }

    matchedChunkUrls.add(normalizedItemUrl);
    candidates.push({
      sourceUrl: verifiedChunk.url,
      sourceTitle: verifiedChunk.title || null,
      originalTitle: toNullableString(item.originalTitle ?? item.title) ?? (verifiedChunk.title || null),
      askingPriceWan: toFinitePositiveNumber(item.askingPriceWan),
      city: toNullableString(item.city),
      district: toNullableString(item.district),
      addressText: toNullableString(item.addressText ?? item.address),
      rooms: toFinitePositiveNumber(item.rooms),
      livingRooms: toFiniteNonNegativeNumber(item.livingRooms),
      bathrooms: toFinitePositiveNumber(item.bathrooms),
      layoutRawText: toNullableString(item.layoutRawText ?? item.layout),
      totalPing: toFinitePositiveNumber(item.totalPing),
      mainBuildingPing: toFinitePositiveNumber(item.mainBuildingPing),
      attachedPing: toFiniteNonNegativeNumber(item.attachedPing),
      parkingPing: toFiniteNonNegativeNumber(item.parkingPing),
      buildingAgeYears: toFiniteNonNegativeNumber(item.buildingAgeYears),
      floorCurrent: toFinitePositiveNumber(item.floorCurrent),
      floorTotal: toFinitePositiveNumber(item.floorTotal),
      floorRawText: toNullableString(item.floorRawText ?? item.floorText),
      buildingType: toBuildingType(item.buildingType),
      hasElevator: toNullableBoolean(item.hasElevator),
      hasParking: toNullableBoolean(item.hasParking),
      parkingType: toNullableString(item.parkingType),
      balcony: toNullableBoolean(item.balcony),
      managementFeeMonthly: toFiniteNonNegativeNumber(item.managementFeeMonthly),
      decorationDescriptionRaw: toNullableString(item.decorationDescriptionRaw),
      conditionDescriptionRaw: toNullableString(item.conditionDescriptionRaw),
      transportationRaw: toNullableString(item.transportationRaw),
      photoUrls: toSafePhotoUrls(item.photoUrls),
      publishedAt: toNullableString(item.publishedAt),
      fetchedAt,
      matchedQueryId: queryId,
      groundingVerified: true,
    });
  }

  // 若 LLM 輸出的 JSON URL 格式與 grounding redirect URI 不一致導致全部被過濾，但 groundingChunks 本身包含真實台灣房源頁面，
  // 僅以真實 chunk 的網址與標題建立「純來源候選」（所有未直接驗證的數值一律為 null，絕不補值或捏造！）
  if (candidates.length === 0 && groundingChunks.length > 0) {
    for (const chunk of groundingChunks) {
      const norm = normalizeUrlForWhitelist(chunk.url);
      if (!norm || matchedChunkUrls.has(norm)) continue;
      if (!isLikelyTaiwanListingChunk(chunk)) continue;
      candidates.push({
        sourceUrl: chunk.url,
        sourceTitle: chunk.title || null,
        originalTitle: chunk.title || null,
        askingPriceWan: null,
        city: null,
        district: null,
        addressText: null,
        rooms: null,
        livingRooms: null,
        bathrooms: null,
        layoutRawText: null,
        totalPing: null,
        mainBuildingPing: null,
        attachedPing: null,
        parkingPing: null,
        buildingAgeYears: null,
        floorCurrent: null,
        floorTotal: null,
        floorRawText: null,
        buildingType: null,
        hasElevator: null,
        hasParking: null,
        parkingType: null,
        balcony: null,
        managementFeeMonthly: null,
        decorationDescriptionRaw: null,
        conditionDescriptionRaw: null,
        transportationRaw: null,
        photoUrls: [],
        publishedAt: null,
        fetchedAt,
        matchedQueryId: queryId,
        groundingVerified: true,
      });
    }
  }

  return { candidates, filteredUnverifiedCount };
}

function buildGeminiSearchPrompt(
  strategy: SearchStrategyQuery,
  criteria: SearchCriteria,
): string {
  return [
    '你是台灣自住購屋公開房源資料整理助手。請使用 Google Search 查詢以下真實公開售屋資訊，並僅根據本次搜尋實際檢索到的網頁內容整理結果。',
    '',
    `【本次搜尋查詢詞】${strategy.query}`,
    `【目標平台】${strategy.targetPlatforms.join('、')}`,
    `【使用者總預算上限】${criteria.budget.totalBudgetMaxWan} 萬元（此為含稅費與修繕總預算）`,
    '',
    '【不可違反之真實性規則】',
    '1. 只能輸出本次 Google Search 實際檢索到的公開售屋物件，sourceUrl 必須完全使用檢索到的原始網址，嚴禁捏造網址或物件。',
    '2. 任何頁面未明確提供的欄位（如開價、坪數、主建物坪數、屋齡、樓層、總樓層、車位、電梯、管理費、刊登日期），一律填入 null，絕不可自行補值或猜測。',
    '3. 若查無真實物件，請直接輸出空陣列 []，絕不捏造範例資料。',
    '',
    '請僅輸出一個 JSON 陣列（不要加多餘說明文字），每筆物件格式如下：',
    '```json',
    '[',
    '  {',
    '    "sourceUrl": "真實檢索到的完整網址",',
    '    "originalTitle": "原始刊登標題或 null",',
    '    "askingPriceWan": 1480,',
    '    "city": "新北市",',
    '    "district": "板橋區",',
    '    "addressText": "文化路二段或社區名稱，未明確提供請填 null",',
    '    "rooms": 3,',
    '    "livingRooms": 2,',
    '    "bathrooms": 2,',
    '    "layoutRawText": "3房2廳2衛",',
    '    "totalPing": 34.5,',
    '    "mainBuildingPing": 23.2,',
    '    "attachedPing": null,',
    '    "parkingPing": null,',
    '    "buildingAgeYears": 18,',
    '    "floorCurrent": 7,',
    '    "floorTotal": 14,',
    '    "floorRawText": "7F/14F",',
    '    "buildingType": "elevator_building | mansion | apartment | townhouse | null",',
    '    "hasElevator": true,',
    '    "hasParking": true,',
    '    "parkingType": "坡道平面或 null",',
    '    "balcony": true,',
    '    "managementFeeMonthly": 2500,',
    '    "decorationDescriptionRaw": "原始刊登中的裝潢描述原文或 null",',
    '    "conditionDescriptionRaw": "原始刊登中的屋況描述原文或 null",',
    '    "transportationRaw": "原始刊登中的捷運或交通描述原文或 null",',
    '    "photoUrls": [],',
    '    "publishedAt": "刊登或更新日期原文或 null"',
    '  }',
    ']',
    '```',
  ].join('\n');
}

function buildCacheKey(model: string, strategy: SearchStrategyQuery): string {
  return `${model}::${strategy.query.trim().toLowerCase()}`;
}

function pruneCacheIfNeeded(): void {
  const now = Date.now();
  for (const [key, entry] of queryCache.entries()) {
    if (entry.expiresAt <= now) {
      queryCache.delete(key);
    }
  }
  while (queryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = queryCache.keys().next().value;
    if (!oldestKey) break;
    queryCache.delete(oldestKey);
  }
}

export class GeminiSearchClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: GeminiSearchClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? GEMINI_SEARCH_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async executeStrategy(
    strategy: SearchStrategyQuery,
    criteria: SearchCriteria,
  ): Promise<{ result: SearchQueryExecutionResult; fromCache: boolean }> {
    const cacheKey = buildCacheKey(this.model, strategy);
    const cached = queryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        result: {
          ...cached.value,
          queryId: strategy.id,
        },
        fromCache: true,
      };
    }

    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(this.model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: buildGeminiSearchPrompt(strategy, criteria) }],
            },
          ],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: 0.1,
          },
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        return {
          fromCache: false,
          result: {
            queryId: strategy.id,
            candidates: [],
            groundingChunks: [],
            filteredUnverifiedCount: 0,
            error: {
              code: 'RATE_LIMITED',
              message:
                'Gemini API 免費額度暫時達上限（HTTP 429），請稍候 1 分鐘後再試，或縮減條件查詢次數。',
            },
          },
        };
      }

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        return {
          fromCache: false,
          result: {
            queryId: strategy.id,
            candidates: [],
            groundingChunks: [],
            filteredUnverifiedCount: 0,
            error: {
              code: 'UPSTREAM_ERROR',
              message: `Gemini 公開搜尋服務回應異常（HTTP ${response.status}）${errorBody ? '，請確認 GEMINI_API_KEY 權限與網路狀態。' : '。'}`,
            },
          },
        };
      }

      const payload = (await response.json()) as GeminiGenerateContentResponse;
      const fetchedAt = new Date().toISOString();
      const groundingChunks = extractGroundingChunks(payload);
      const combinedText = (payload.candidates?.[0]?.content?.parts ?? [])
        .map((part) => part.text ?? '')
        .join('\n');
      const rawItems = parseJsonArrayFromModelText(combinedText);

      const { candidates, filteredUnverifiedCount } =
        filterCandidatesByGroundingWhitelist({
          rawItems,
          groundingChunks,
          queryId: strategy.id,
          fetchedAt,
        });

      const result: SearchQueryExecutionResult = {
        queryId: strategy.id,
        candidates,
        groundingChunks,
        filteredUnverifiedCount,
      };

      if (this.cacheTtlMs > 0) {
        pruneCacheIfNeeded();
        queryCache.set(cacheKey, {
          expiresAt: Date.now() + this.cacheTtlMs,
          value: result,
        });
      }

      return { result, fromCache: false };
    } catch (error) {
      const isAbort =
        error instanceof Error &&
        (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));
      return {
        fromCache: false,
        result: {
          queryId: strategy.id,
          candidates: [],
          groundingChunks: [],
          filteredUnverifiedCount: 0,
          error: {
            code: isAbort ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR',
            message: isAbort
              ? '公開房源搜尋逾時（超過等待時間），建議稍後重試或縮小搜尋區域範圍。'
              : '無法連線至 Gemini 公開搜尋服務，請稍後再試。',
          },
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
