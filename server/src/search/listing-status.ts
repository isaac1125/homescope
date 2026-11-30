import type { ListingStatus, PropertyRecord } from '@homescope/shared';
import type { ListingStatusCheckOutcome } from './types';

const DEFAULT_STATUS_TIMEOUT_MS = 4_000;
const DEFAULT_CONCURRENCY = 3;
const MAX_BODY_INSPECT_BYTES = 64 * 1024;

const DELISTED_PATTERNS: RegExp[] = [
  /此物件已下架/,
  /物件已下架/,
  /已售出/,
  /已成交/,
  /物件已關閉/,
  /此筆資料已下架/,
  /該物件已失效/,
  /找不到此物件/,
  /物件不存在/,
  /已結束刊登/,
];

const ACTIVE_LISTING_PATTERNS: RegExp[] = [
  /開價|總價|單價|格局|坪數|屋齡|樓層|預約看屋|聯絡房仲|物件編號/,
];

const BLOCKED_CHALLENGE_PATTERNS: RegExp[] = [
  /cloudflare|cf-challenge|access denied|captcha|驗證您是真人|請完成驗證/i,
];

/**
 * SSRF 防護：拒絕內網、loopback、link-local 與非 http(s) URL
 */
export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }

    // IPv4 私有與 link-local 網段檢查
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
      if (
        a === 127 ||
        a === 10 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return false;
      }
    }

    // IPv6 私有或 link-local
    if (host.includes(':')) {
      const stripped = host.replace(/^\[|\]$/g, '');
      if (
        stripped === '::1' ||
        stripped.startsWith('fc') ||
        stripped.startsWith('fd') ||
        stripped.startsWith('fe80')
      ) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

async function readLimitedText(response: Response): Promise<string> {
  if (!response.body) {
    const full = await response.text().catch(() => '');
    return full.slice(0, MAX_BODY_INSPECT_BYTES);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let collected = '';
  let bytesRead = 0;

  try {
    while (bytesRead < MAX_BODY_INSPECT_BYTES) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      bytesRead += value.byteLength;
      collected += decoder.decode(value, { stream: true });
    }
  } catch {
    // 忽略中斷讀取錯誤，保留已取得片段
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return collected;
}

/**
 * Step 6：單一網址輕量刊登狀態查核（禮貌、短逾時、不大量爬取）
 * 嚴格遵守核心規則 5：絕不將「搜尋結果存在」等同於「仍在售」。
 */
export async function checkSingleListingStatus(
  url: string,
  options?: {
    timeoutMs?: number;
    fetchFn?: typeof fetch;
  },
): Promise<ListingStatusCheckOutcome> {
  const checkedAt = new Date().toISOString();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_STATUS_TIMEOUT_MS;
  const fetchFn = options?.fetchFn ?? fetch;

  if (!isSafePublicHttpUrl(url)) {
    return {
      url,
      status: 'unknown',
      httpStatusCode: null,
      reason: '網址格式不支援公開查核（非公開 HTTP/HTTPS 網址）。',
      checkedAt,
    };
  }

  // Google Grounding redirect 連結不直接當作網站頁內狀態驗證，標記「搜尋結果可見，尚未確認是否在售」
  if (url.includes('vertexaisearch.cloud.google.com/grounding-api-redirect')) {
    return {
      url,
      status: 'search_visible_unverified',
      httpStatusCode: null,
      reason: '透過搜尋轉址連結取得，請點擊來源連結於原平台確認是否在售。',
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'HomeScope-ListingStatusChecker/1.0 (+public-link-verification)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
      signal: controller.signal,
    });

    const statusCode = response.status;

    if (statusCode === 404 || statusCode === 410) {
      return {
        url,
        status: 'link_broken',
        httpStatusCode: statusCode,
        reason: `來源頁面回傳 HTTP ${statusCode}，連結已失效或物件頁已移除。`,
        checkedAt,
      };
    }

    if (statusCode === 401 || statusCode === 403 || statusCode === 429) {
      return {
        url,
        status: 'search_visible_unverified',
        httpStatusCode: statusCode,
        reason: `來源網站限制自動化檢查（HTTP ${statusCode}），搜尋結果可見但尚未確認是否在售。`,
        checkedAt,
      };
    }

    if (statusCode >= 500) {
      return {
        url,
        status: 'unknown',
        httpStatusCode: statusCode,
        reason: `來源網站暫時異常（HTTP ${statusCode}），狀態未知。`,
        checkedAt,
      };
    }

    if (statusCode >= 200 && statusCode < 300) {
      const snippet = await readLimitedText(response);
      if (BLOCKED_CHALLENGE_PATTERNS.some((pattern) => pattern.test(snippet))) {
        return {
          url,
          status: 'search_visible_unverified',
          httpStatusCode: statusCode,
          reason: '來源網站啟用防爬蟲驗證頁面，搜尋結果可見但無法自動確認是否在售。',
          checkedAt,
        };
      }
      if (DELISTED_PATTERNS.some((pattern) => pattern.test(snippet))) {
        return {
          url,
          status: 'delisted',
          httpStatusCode: statusCode,
          reason: '頁面內容顯示物件已下架、已售出或已關閉刊登。',
          checkedAt,
        };
      }
      if (ACTIVE_LISTING_PATTERNS.some((pattern) => pattern.test(snippet))) {
        return {
          url,
          status: 'active_confirmed',
          httpStatusCode: statusCode,
          reason: '頁面可正常開啟且包含房源刊登欄位（仍建議向房仲確認最新成交狀況）。',
          checkedAt,
        };
      }
      return {
        url,
        status: 'search_visible_unverified',
        httpStatusCode: statusCode,
        reason: '頁面可開啟但未偵測到明確在售標記，維持「搜尋結果可見，尚未確認是否在售」。',
        checkedAt,
      };
    }

    return {
      url,
      status: 'unknown',
      httpStatusCode: statusCode,
      reason: `來源回應 HTTP ${statusCode}，無法確認刊登狀態。`,
      checkedAt,
    };
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));
    return {
      url,
      status: 'unknown',
      httpStatusCode: null,
      reason: isAbort
        ? '來源頁面查核逾時，狀態未知（請手動點開原始連結確認）。'
        : '來源頁面查核連線失敗，狀態未知。',
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

const STATUS_PRIORITY: Record<ListingStatus, number> = {
  active_confirmed: 5,
  search_visible_unverified: 4,
  listed_in_search_unverified: 4,
  unknown: 3,
  delisted: 2,
  link_broken: 1,
  page_invalid: 1,
};

/**
 * 有限並發（預設 3）批量查核所有物件的來源刊登狀態
 */
export async function verifyListingStatusesForProperties(
  properties: PropertyRecord[],
  options?: {
    concurrency?: number;
    timeoutMs?: number;
    fetchFn?: typeof fetch;
    enabled?: boolean;
  },
): Promise<PropertyRecord[]> {
  if (options?.enabled === false || properties.length === 0) {
    return properties;
  }

  const concurrency = Math.max(1, options?.concurrency ?? DEFAULT_CONCURRENCY);
  const uniqueUrls = Array.from(
    new Set(
      properties.flatMap((prop) => prop.sourcesSummary.map((src) => src.originalUrl)),
    ),
  );

  const outcomeByUrl = new Map<string, ListingStatusCheckOutcome>();
  let cursor = 0;

  const worker = async () => {
    while (cursor < uniqueUrls.length) {
      const idx = cursor;
      cursor += 1;
      const targetUrl = uniqueUrls[idx];
      const outcome = await checkSingleListingStatus(targetUrl, {
        timeoutMs: options?.timeoutMs,
        fetchFn: options?.fetchFn,
      });
      outcomeByUrl.set(targetUrl, outcome);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, uniqueUrls.length) }, () => worker()),
  );

  return properties.map((prop) => {
    const updatedSources = prop.sourcesSummary.map((src) => {
      const outcome = outcomeByUrl.get(src.originalUrl);
      if (!outcome) return src;
      return {
        ...src,
        sourceListingStatus: outcome.status,
        httpStatusCode: outcome.httpStatusCode,
        statusReason: outcome.reason,
      };
    });

    // 若多平台來源有任一確認在售，取最具參考價值之狀態
    const aggregateStatus = updatedSources.reduce<ListingStatus>(
      (best, src) =>
        STATUS_PRIORITY[src.sourceListingStatus] > STATUS_PRIORITY[best]
          ? src.sourceListingStatus
          : best,
      updatedSources[0]?.sourceListingStatus ?? 'unknown',
    );

    return {
      ...prop,
      listingStatus: aggregateStatus,
      sourcesSummary: updatedSources,
    };
  });
}
