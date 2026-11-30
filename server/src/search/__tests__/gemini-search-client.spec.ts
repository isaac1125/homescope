import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultSearchCriteria } from '@homescope/shared';
import {
  clearGeminiSearchCache,
  filterCandidatesByGroundingWhitelist,
  GeminiSearchClient,
} from '../gemini-search-client';
import { planSearchQueries } from '../query-planner';

describe('gemini-search-client（Step 3 合法搜尋與真實來源白名單）', () => {
  beforeEach(() => {
    clearGeminiSearchCache();
  });

  it('強制過濾任何不在 groundingChunks 真實白名單內的捏造網址與不安全協議', () => {
    const realUrl = 'https://sale.591.com.tw/home/house/detail/2/16888888.html';
    const groundingChunks = [
      {
        url: realUrl,
        title: '板橋新埔陽光三房含車位 - 591房屋交易網',
        domain: 'sale.591.com.tw',
      },
    ];

    const rawItems = [
      {
        sourceUrl: realUrl,
        originalTitle: '板橋新埔陽光三房含車位',
        askingPriceWan: 1480,
        city: '新北市',
        district: '板橋區',
        totalPing: 34.2,
      },
      {
        sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/99999999.html',
        originalTitle: 'AI 捏造的高CP值物件',
        askingPriceWan: 999,
      },
      {
        sourceUrl: 'javascript:alert(1)',
        originalTitle: '不安全連結',
        askingPriceWan: 1200,
      },
    ];

    const { candidates, filteredUnverifiedCount } =
      filterCandidatesByGroundingWhitelist({
        rawItems,
        groundingChunks,
        queryId: 'q1',
        fetchedAt: '2026-11-30T03:00:00.000Z',
      });

    expect(candidates).toHaveLength(1);
    expect(candidates[0].sourceUrl).toBe(realUrl);
    expect(candidates[0].groundingVerified).toBe(true);
    expect(filteredUnverifiedCount).toBe(2);
  });

  it('呼叫 Gemini API 啟用 google_search tool 並啟用短時快取節省免費額度', async () => {
    const criteria = createDefaultSearchCriteria();
    const strategy = planSearchQueries(criteria)[0];
    const realUrl = 'https://buy.yungching.com.tw/house/5566778';

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify([
                      {
                        sourceUrl: realUrl,
                        originalTitle: '江子翠電梯三房',
                        askingPriceWan: 1520,
                        city: '新北市',
                        district: '板橋區',
                        rooms: 3,
                        totalPing: 33.5,
                        floorCurrent: 6,
                        floorTotal: 12,
                      },
                    ]),
                  },
                ],
              },
              groundingMetadata: {
                groundingChunks: [
                  {
                    web: {
                      uri: realUrl,
                      title: '江子翠電梯三房 - 永慶房仲網',
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const client = new GeminiSearchClient({
      apiKey: 'test-key-not-real',
      fetchFn: mockFetch,
      cacheTtlMs: 60_000,
    });

    const first = await client.executeStrategy(strategy, criteria);
    expect(first.fromCache).toBe(false);
    expect(first.result.candidates).toHaveLength(1);
    expect(first.result.candidates[0].sourceUrl).toBe(realUrl);

    // 確認請求有帶上 google_search tool 與 header key（絕不放 URL query）
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(String(calledUrl)).toContain('gemini-2.5-flash:generateContent');
    expect(String(calledUrl)).not.toContain('test-key-not-real');
    expect(JSON.parse(String(calledInit?.body)).tools).toEqual([{ google_search: {} }]);

    // 第二次同策略命中快取，不重打 API
    const second = await client.executeStrategy(strategy, criteria);
    expect(second.fromCache).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('妥善處理 HTTP 429 額度上限與逾時錯誤，回傳繁體中文提示', async () => {
    const criteria = createDefaultSearchCriteria();
    const strategy = planSearchQueries(criteria)[0];

    const rateLimitFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('Quota exceeded', { status: 429 }),
    );
    const client429 = new GeminiSearchClient({
      apiKey: 'test-key',
      fetchFn: rateLimitFetch,
      cacheTtlMs: 0,
    });
    const res429 = await client429.executeStrategy(strategy, criteria);
    expect(res429.result.error?.code).toBe('RATE_LIMITED');
    expect(res429.result.error?.message).toContain('429');

    const abortError = new Error('The operation was aborted');
    abortError.name = 'AbortError';
    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(abortError);
    const clientTimeout = new GeminiSearchClient({
      apiKey: 'test-key',
      fetchFn: timeoutFetch,
      cacheTtlMs: 0,
    });
    const resTimeout = await clientTimeout.executeStrategy(strategy, criteria);
    expect(resTimeout.result.error?.code).toBe('UPSTREAM_TIMEOUT');
    expect(resTimeout.result.error?.message).toContain('逾時');
  });
});
