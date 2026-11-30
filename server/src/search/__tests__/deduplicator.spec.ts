import { describe, expect, it } from 'vitest';
import { deduplicateProperties } from '../deduplicator';
import { normalizeSearchCandidate } from '../normalizer';
import type { RawSearchCandidate } from '../types';

function makeNormalized(overrides: Partial<RawSearchCandidate>) {
  return normalizeSearchCandidate({
    sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/1001.html',
    sourceTitle: '板橋文化路陽光三房 - 591房屋交易網',
    originalTitle: '板橋文化路陽光三房',
    askingPriceWan: 1420,
    city: '新北市',
    district: '板橋區',
    addressText: '文化路二段',
    rooms: 3,
    livingRooms: 2,
    bathrooms: 2,
    layoutRawText: '3房2廳2衛',
    totalPing: 34.5,
    mainBuildingPing: 23.0,
    attachedPing: null,
    parkingPing: null,
    buildingAgeYears: 19,
    floorCurrent: 8,
    floorTotal: 14,
    floorRawText: '8F/14F',
    buildingType: 'elevator_building',
    hasElevator: true,
    hasParking: true,
    parkingType: '坡道平面',
    balcony: true,
    managementFeeMonthly: 2500,
    decorationDescriptionRaw: null,
    conditionDescriptionRaw: null,
    transportationRaw: '近江子翠站',
    photoUrls: [],
    publishedAt: '2026-11-25',
    fetchedAt: '2026-11-30T03:00:00.000Z',
    matchedQueryId: 'q1',
    groundingVerified: true,
    ...overrides,
  });
}

describe('deduplicator（Step 5 跨平台去重與疑似重複標記）', () => {
  it('高把握同一物件跨平台合併，保留全部來源連結與不同開價', () => {
    const from591 = makeNormalized({
      sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/1001.html',
      askingPriceWan: 1420,
      originalTitle: '板橋文化路二段江子翠陽光三房車',
    });
    const fromYungching = makeNormalized({
      sourceUrl: 'https://buy.yungching.com.tw/house/998877',
      sourceTitle: '江子翠文化路二段美三房車 - 永慶房仲網',
      originalTitle: '江子翠文化路二段美三房車',
      askingPriceWan: 1468,
      totalPing: 34.7,
      fetchedAt: '2026-11-30T03:02:00.000Z',
    });

    const result = deduplicateProperties([from591, fromYungching]);
    expect(result).toHaveLength(1);
    expect(result[0].dedupeStatus).toBe('merged_multi_source');
    expect(result[0].sourcesSummary).toHaveLength(2);
    expect(result[0].sourcesSummary.map((s) => s.platform)).toEqual([
      '591',
      'yungching',
    ]);
    expect(result[0].askingPriceWan).toEqual({
      min: 1420,
      max: 1468,
      primary: 1420,
      hasDiscrepancy: true,
    });
  });

  it('證據不足無法確定是否同一物件時，絕不武斷合併，僅標記 suspected_duplicate', () => {
    const a = makeNormalized({
      sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/2001.html',
      originalTitle: '板橋捷運美三房高樓景觀',
      addressText: null, // 缺少地址路段
      floorCurrent: null,
      floorTotal: null,
      floorRawText: null,
      totalPing: 35.0,
      askingPriceWan: 1480,
    });
    const b = makeNormalized({
      sourceUrl: 'https://www.rakuya.com.tw/sell_item/info?ehid=2002',
      sourceTitle: '板橋捷運美三房景觀戶 - 樂屋網',
      originalTitle: '板橋捷運美三房景觀戶',
      addressText: null,
      floorCurrent: null,
      floorTotal: null,
      floorRawText: null,
      totalPing: 35.2,
      askingPriceWan: 1510,
    });

    const result = deduplicateProperties([a, b]);
    expect(result).toHaveLength(2);
    expect(result[0].dedupeStatus).toBe('suspected_duplicate');
    expect(result[1].dedupeStatus).toBe('suspected_duplicate');
    expect(result[0].suspectedDuplicateNote).toContain('疑似為同一物件');
    expect(result[1].suspectedDuplicateNote).toContain('未自動合併');
  });

  it('樓層或行政區明顯不同時判定為不同物件', () => {
    const floor5 = makeNormalized({
      sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/3001.html',
      floorCurrent: 5,
      floorTotal: 14,
    });
    const floor9 = makeNormalized({
      sourceUrl: 'https://buy.yungching.com.tw/house/3002',
      floorCurrent: 9,
      floorTotal: 14,
    });

    const result = deduplicateProperties([floor5, floor9]);
    expect(result).toHaveLength(2);
    expect(result[0].dedupeStatus).toBe('unique');
    expect(result[1].dedupeStatus).toBe('unique');
  });
});
