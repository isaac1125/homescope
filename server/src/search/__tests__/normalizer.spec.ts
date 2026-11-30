import { describe, expect, it } from 'vitest';
import {
  calculateThreeScenarios,
  createDefaultSearchCriteria,
  evaluateHardFilters,
} from '@homescope/shared';
import { normalizeSearchCandidate } from '../normalizer';
import type { RawSearchCandidate } from '../types';

function makeCandidate(overrides: Partial<RawSearchCandidate> = {}): RawSearchCandidate {
  return {
    sourceUrl: 'https://sale.591.com.tw/home/house/detail/2/123456.html',
    sourceTitle: '板橋新埔三房電梯 - 591房屋交易網',
    originalTitle: '板橋新埔三房電梯',
    askingPriceWan: 1450,
    city: '新北市',
    district: '板橋區',
    addressText: '文化路一段',
    rooms: 3,
    livingRooms: 2,
    bathrooms: 2,
    layoutRawText: '3房2廳2衛',
    totalPing: 34.5,
    mainBuildingPing: 22.8,
    attachedPing: null,
    parkingPing: null,
    buildingAgeYears: 18,
    floorCurrent: 7,
    floorTotal: 14,
    floorRawText: '7F/14F',
    buildingType: 'elevator_building',
    hasElevator: true,
    hasParking: true,
    parkingType: '坡道平面',
    balcony: true,
    managementFeeMonthly: 2400,
    decorationDescriptionRaw: '屋主溫馨百萬裝潢，拎包入住',
    conditionDescriptionRaw: null,
    transportationRaw: '近捷運新埔站步行約6分鐘',
    photoUrls: ['https://img.example.com/1.jpg'],
    publishedAt: '2026-11-28',
    fetchedAt: '2026-11-30T03:00:00.000Z',
    matchedQueryId: 'strategy-primary-platforms',
    groundingVerified: true,
    ...overrides,
  };
}

describe('normalizer（Step 4 欄位標準化與缺值 null 保護）', () => {
  it('任何未明確提供的欄位皆保留 null，絕不自行補值或推測頂樓', () => {
    const candidate = makeCandidate({
      askingPriceWan: null,
      totalPing: null,
      mainBuildingPing: null,
      buildingAgeYears: null,
      floorCurrent: 12,
      floorTotal: null, // 缺少總樓層
      floorRawText: null,
      hasElevator: null,
      hasParking: null,
      parkingType: null,
      publishedAt: null,
      decorationDescriptionRaw: null,
    });

    const record = normalizeSearchCandidate(candidate);

    expect(record.isMockFixture).toBe(false);
    expect(record.askingPriceWan.primary).toBeNull();
    expect(record.area.totalPing).toBeNull();
    expect(record.area.mainBuildingPing).toBeNull();
    expect(record.buildingAgeYears).toBeNull();
    // 核心規則 11 & 14：缺少總樓層時絕不推測是否為頂樓
    expect(record.floor.isTopFloor).toBeNull();
    expect(record.hasElevator).toBeNull();
    expect(record.parking.hasParking).toBeNull();
    expect(record.publishedAt).toBeNull();
    expect(record.lastFetchedAt).toBe('2026-11-30T03:00:00.000Z');
    expect(record.missingFields).toContain('開價');
    expect(record.missingFields).toContain('樓層／總樓層');

    // 套用既有 shared 總成本引擎與硬性條件過濾：缺開價不亂算、缺樓層不誤判頂樓
    const criteria = createDefaultSearchCriteria();
    const scenarios = calculateThreeScenarios(record, criteria);
    expect(scenarios.conservative.isCalculable).toBe(false);
    expect(scenarios.reasonable.isCalculable).toBe(false);

    const hardFilter = evaluateHardFilters(
      record,
      criteria,
      scenarios.conservative.totalCostWan,
    );
    expect(hardFilter.passed).toBe(true);
    expect(hardFilter.uncertainChecks.map((c) => c.rule)).toContain('top_floor');
    expect(hardFilter.uncertainChecks.map((c) => c.rule)).toContain('total_budget');
  });

  it('僅在所在樓層與總樓層皆明確提供時才判定頂樓，且裝潢描述標記為房仲宣稱', () => {
    const topFloorRecord = normalizeSearchCandidate(
      makeCandidate({ floorCurrent: 14, floorTotal: 14, floorRawText: '14F/14F' }),
    );
    expect(topFloorRecord.floor.isTopFloor).toBe(true);
    expect(topFloorRecord.decorationAssessment.evidences[0].evidenceType).toBe(
      'agent_claim',
    );
    // 無實價登錄時 sampleCount = 0 且 medianUnitPriceWan = null（核心規則 7）
    expect(topFloorRecord.comparableSales.sampleCount).toBe(0);
    expect(topFloorRecord.comparableSales.medianUnitPriceWan).toBeNull();
  });
});
