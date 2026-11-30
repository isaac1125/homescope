import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultSearchCriteria } from '@homescope/shared';
import { clearGeminiSearchCache, runPropertySearchPipeline } from '@homescope/server';
import { GET, POST } from '../search';

describe('/api/search Serverless Function 與完整 Phase 2 管線', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    clearGeminiSearchCache();
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('GET /api/search 僅回報設定狀態，絕不洩漏金鑰值', async () => {
    const resNoKey = await GET();
    const jsonNoKey = (await resNoKey.json()) as Record<string, unknown>;
    expect(resNoKey.status).toBe(200);
    expect(jsonNoKey.configured).toBe(false);
    expect(jsonNoKey.mode).toBe('demo_no_key');

    process.env.GEMINI_API_KEY = 'super-secret-value-do-not-leak';
    const resWithKey = await GET();
    const textWithKey = await resWithKey.text();
    expect(textWithKey).not.toContain('super-secret-value-do-not-leak');
    expect(JSON.parse(textWithKey).configured).toBe(true);
  });

  it('POST /api/search 未設定 GEMINI_API_KEY 時誠實回傳 demo_no_key，絕不假裝即時搜尋結果', async () => {
    const criteria = createDefaultSearchCriteria();
    const req = new Request('http://127.0.0.1/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ criteria }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      mode: string;
      errorCode: string;
      properties: unknown[];
      strategies: unknown[];
      notice: string;
    };

    expect(body.mode).toBe('demo_no_key');
    expect(body.errorCode).toBe('MISSING_API_KEY');
    expect(body.properties).toEqual([]);
    expect(body.strategies.length).toBeGreaterThanOrEqual(2);
    expect(body.notice).toContain('GEMINI_API_KEY');
  });

  it('POST /api/search 收到無效 JSON 或非法條件時回傳 HTTP 400', async () => {
    const badJsonReq = new Request('http://127.0.0.1/api/search', {
      method: 'POST',
      body: '{invalid-json',
    });
    const badJsonRes = await POST(badJsonReq);
    expect(badJsonRes.status).toBe(400);

    const invalidCriteria = createDefaultSearchCriteria();
    invalidCriteria.budget.totalBudgetMaxWan = 0;
    const badCriteriaReq = new Request('http://127.0.0.1/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ criteria: invalidCriteria }),
    });
    const badCriteriaRes = await POST(badCriteriaReq);
    expect(badCriteriaRes.status).toBe(400);
  });

  it('runPropertySearchPipeline 正常情境下完整串接 Step 1–6（白名單過濾 + 跨平台合併 + 刊登狀態查核）', async () => {
    const criteria = createDefaultSearchCriteria();
    const url591 = 'https://sale.591.com.tw/home/house/detail/2/888001.html';
    const urlYc = 'https://buy.yungching.com.tw/house/888002';

    const mockSearchFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify([
                        {
                          sourceUrl: url591,
                          originalTitle: '板橋文化路二段三房電梯含車位',
                          askingPriceWan: 1380,
                          city: '新北市',
                          district: '板橋區',
                          addressText: '文化路二段',
                          rooms: 3,
                          livingRooms: 2,
                          bathrooms: 2,
                          totalPing: 33.8,
                          mainBuildingPing: 22.1,
                          buildingAgeYears: 18,
                          floorCurrent: 7,
                          floorTotal: 14,
                          buildingType: 'elevator_building',
                          hasElevator: true,
                          hasParking: true,
                          parkingType: '坡道平面',
                        },
                        {
                          sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/fabricated.html',
                          originalTitle: 'AI捏造房源',
                          askingPriceWan: 888,
                        },
                      ]),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: url591, title: '板橋文化路二段三房電梯含車位 - 591' } },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify([
                        {
                          sourceUrl: urlYc,
                          originalTitle: '江子翠文化路二段美三房車',
                          askingPriceWan: 1420,
                          city: '新北市',
                          district: '板橋區',
                          addressText: '文化路二段',
                          rooms: 3,
                          livingRooms: 2,
                          bathrooms: 2,
                          totalPing: 34.0,
                          buildingAgeYears: 18,
                          floorCurrent: 7,
                          floorTotal: 14,
                          buildingType: 'elevator_building',
                          hasElevator: true,
                        },
                      ]),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: urlYc, title: '江子翠文化路二段美三房車 - 永慶房屋' } },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const mockStatusFetch = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const target = String(input);
      if (target.includes('yungching')) {
        return new Response('<html>總價 1420 萬 格局 3房 預約看屋</html>', { status: 200 });
      }
      return new Response('Forbidden', { status: 403 });
    });

    const response = await runPropertySearchPipeline(
      { criteria, maxQueries: 2, checkListingStatus: true },
      {
        apiKey: 'mock-valid-key',
        searchFetchFn: mockSearchFetch,
        statusFetchFn: mockStatusFetch,
        cacheTtlMs: 0,
      },
    );

    expect(response.mode).toBe('live_gemini_grounding');
    expect(response.strategies).toHaveLength(2);
    expect(response.stats.filteredUnverifiedUrlCount).toBe(1);
    // 591 與永慶跨平台合併成 1 筆
    expect(response.properties).toHaveLength(1);
    expect(response.properties[0].dedupeStatus).toBe('merged_multi_source');
    expect(response.properties[0].sourcesSummary).toHaveLength(2);
    expect(response.properties[0].askingPriceWan.hasDiscrepancy).toBe(true);
    expect(response.properties[0].listingStatus).toBe('active_confirmed');
    expect(response.stats.passedHardFilterCount).toBe(1);
    expect(response.stats.listingStatusSummary.activeConfirmed).toBe(1);
  });

  it('runPropertySearchPipeline 在上游 429 錯誤時回傳 mode=error 與清楚繁中訊息', async () => {
    const criteria = createDefaultSearchCriteria();
    const response = await runPropertySearchPipeline(
      { criteria, maxQueries: 2 },
      {
        apiKey: 'mock-valid-key',
        searchFetchFn: vi.fn<typeof fetch>().mockResolvedValue(
          new Response('Too Many Requests', { status: 429 }),
        ),
        cacheTtlMs: 0,
      },
    );

    expect(response.mode).toBe('error');
    expect(response.errorCode).toBe('RATE_LIMITED');
    expect(response.notice).toContain('429');
  });
});
