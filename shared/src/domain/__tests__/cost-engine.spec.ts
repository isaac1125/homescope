import { describe, expect, it } from 'vitest';
import {
  calculateMaxPurchasePrice,
  calculateThreeScenarios,
  calculateTotalCost,
  createDefaultSearchCriteria,
  evaluateBudgetAlert,
  type PropertyRecord,
} from '../../index';

function buildSampleProperty(overrides: Partial<PropertyRecord> = {}): PropertyRecord {
  return {
    propertyId: 'test_prop_1',
    canonicalTitle: '測試板橋電梯三房',
    isMockFixture: true,
    fixtureScenarioTag: '測試',
    city: '新北市',
    district: '板橋區',
    addressText: '新北市板橋區文化路',
    locationPrecision: 'street_or_landmark',
    askingPriceWan: { min: 1400, max: 1400, primary: 1400, hasDiscrepancy: false },
    layout: { rooms: 3, livingRooms: 2, bathrooms: 2, isThreePlusOne: false, rawText: '3房2廳2衛' },
    area: { totalPing: 32, mainBuildingPing: 22, attachedPing: 2, parkingPing: 0 },
    buildingAgeYears: 15,
    floor: { current: 7, total: 12, isTopFloor: false, isGroundFloor: false, rawText: '7F/12F' },
    buildingType: 'elevator_building',
    hasElevator: true,
    parking: { hasParking: false, type: null, rawText: '無' },
    balcony: true,
    managementFeeMonthly: 2000,
    listingStatus: 'listed_in_search_unverified',
    dedupeStatus: 'unique',
    suspectedDuplicateNote: null,
    sourcesSummary: [
      {
        sourceId: 'src_1',
        platform: '591',
        platformLabel: '591',
        askingPriceWan: 1400,
        originalTitle: '測試',
        originalUrl: 'https://example.com/1',
        fetchedAt: '2026-11-30T00:00:00Z',
        sourceListingStatus: 'listed_in_search_unverified',
      },
    ],
    comparableSales: {
      sampleCount: 5,
      medianUnitPriceWan: 40,
      periodLabel: '近一年',
      dataSource: '內政部實價登錄',
    },
    decorationAssessment: {
      level: 2,
      label: '局部整理',
      estimatedConditionGrade: 'B',
      note: '',
      evidences: [],
    },
    risks: [],
    commuteSummary: {
      nearestStation: '江子翠站',
      estimatedMinutes: 25,
      isEstimated: true,
      note: '靜態估算',
    },
    pros: [],
    questionsToVerify: [],
    lastFetchedAt: '2026-11-30T00:00:00Z',
    ...overrides,
  };
}

describe('evaluateBudgetAlert 預算警示燈號邊界', () => {
  it('精準區分綠燈(<85%)、黃燈(85%-95%)、紅燈(>95%-100%)與超預算(>100%)', () => {
    expect(evaluateBudgetAlert(849.9, 1000).level).toBe('green');
    expect(evaluateBudgetAlert(850, 1000).level).toBe('yellow');
    expect(evaluateBudgetAlert(950, 1000).level).toBe('yellow');
    expect(evaluateBudgetAlert(950.1, 1000).level).toBe('red');
    expect(evaluateBudgetAlert(1000, 1000).level).toBe('red');
    expect(evaluateBudgetAlert(1000.1, 1000).level).toBe('over_budget');
  });
});

describe('calculateTotalCost 購屋總成本引擎', () => {
  it('正確加總三大類成本，且每一項目都附上明確假設', () => {
    const res = calculateTotalCost({
      purchasePriceWan: 1400,
      totalBudgetMaxWan: 1800,
      conditionGrade: 'B',
      referencePing: 32,
      includeRenovation: true,
      includeFurnitureAppliances: true,
      includeEmergencyReserve: true,
      includeLoanInterest: false,
      useLoan: true,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
    });

    expect(res.totalCostWan).toBeCloseTo(
      res.houseSubtotalWan + res.renovationSubtotalWan + res.otherSubtotalWan,
      1,
    );
    expect(res.houseSubtotalWan).toBeGreaterThan(1400);
    expect(res.renovationSubtotalWan).toBeGreaterThan(0);
    expect(res.otherSubtotalWan).toBeGreaterThan(0);
    expect(res.monthlyMortgagePaymentWan).toBeGreaterThan(0);
    expect(res.allAssumptions.length).toBeGreaterThan(5);
    for (const item of res.items) {
      expect(item.assumptions.length).toBeGreaterThan(0);
    }
  });

  it('支援關閉裝修／家具家電／緊急預備金／貸款開關', () => {
    const res = calculateTotalCost({
      purchasePriceWan: 1200,
      totalBudgetMaxWan: 1800,
      conditionGrade: 'B',
      referencePing: 30,
      includeRenovation: false,
      includeFurnitureAppliances: false,
      includeEmergencyReserve: false,
      includeLoanInterest: false,
      useLoan: false,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
    });

    expect(res.renovationSubtotalWan).toBe(0);
    // 僅保留搬遷費 3 萬
    expect(res.otherSubtotalWan).toBe(3);
    expect(res.loanPrincipalWan).toBe(0);
    expect(res.monthlyMortgagePaymentWan).toBe(0);
  });

  it('支援單項覆寫金額並標記 isOverridden，清除後還原公式值', () => {
    const base = calculateTotalCost({
      purchasePriceWan: 1400,
      totalBudgetMaxWan: 1800,
      conditionGrade: 'B',
      referencePing: 32,
      includeRenovation: true,
      includeFurnitureAppliances: true,
      includeEmergencyReserve: true,
      includeLoanInterest: false,
      useLoan: true,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
    });

    const overridden = calculateTotalCost({
      purchasePriceWan: 1400,
      totalBudgetMaxWan: 1800,
      conditionGrade: 'B',
      referencePing: 32,
      includeRenovation: true,
      includeFurnitureAppliances: true,
      includeEmergencyReserve: true,
      includeLoanInterest: false,
      useLoan: true,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
      overrides: { painting: 25, emergencyReserve: 60 },
    });

    const paintingItem = overridden.items.find((i) => i.key === 'painting');
    const reserveItem = overridden.items.find((i) => i.key === 'emergencyReserve');
    expect(paintingItem?.isOverridden).toBe(true);
    expect(paintingItem?.amountWan).toBe(25);
    expect(reserveItem?.isOverridden).toBe(true);
    expect(reserveItem?.amountWan).toBe(60);
    expect(overridden.totalCostWan).toBeGreaterThan(base.totalCostWan);
  });
});

describe('calculateMaxPurchasePrice 反推建議成交價上限', () => {
  it('反推之成交價上限代回 calculateTotalCost 後絕不超過總預算', () => {
    const params = {
      totalBudgetMaxWan: 1800,
      conditionGrade: 'B' as const,
      referencePing: 32,
      includeRenovation: true,
      includeFurnitureAppliances: true,
      includeEmergencyReserve: true,
      includeLoanInterest: false,
      useLoan: true,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
    };

    const maxPrice = calculateMaxPurchasePrice(params);
    expect(maxPrice).toBeGreaterThan(1000);
    expect(maxPrice).toBeLessThan(1800);

    const check = calculateTotalCost({ ...params, purchasePriceWan: maxPrice });
    expect(check.totalCostWan).toBeLessThanOrEqual(params.totalBudgetMaxWan);

    const plusOne = calculateTotalCost({ ...params, purchasePriceWan: maxPrice + 2 });
    expect(plusOne.totalCostWan).toBeGreaterThan(params.totalBudgetMaxWan);
  });
});

describe('calculateThreeScenarios 三情境試算與實價登錄防呆', () => {
  it('實價登錄樣本 >= 3 筆時，三情境皆可計算', () => {
    const criteria = createDefaultSearchCriteria();
    const property = buildSampleProperty({
      comparableSales: {
        sampleCount: 6,
        medianUnitPriceWan: 40,
        periodLabel: '近 12 個月',
        dataSource: '內政部實價登錄',
      },
    });

    const res = calculateThreeScenarios(property, criteria);
    expect(res.conservative.isCalculable).toBe(true);
    expect(res.conservative.estimatedPurchasePriceWan).toBe(1372); // 1400 * 0.98
    expect(res.reasonable.isCalculable).toBe(true);
    expect(res.reasonable.estimatedPurchasePriceWan).toBe(1280); // 40 * 32
    expect(res.aggressive.isCalculable).toBe(true);
    expect(res.aggressive.estimatedPurchasePriceWan).toBe(1232); // 1400 * 0.88
    expect(res.aggressive.assumptions[0]).toContain('假設性試算');
  });

  it('實價登錄樣本 < 3 筆時，合理議價不可憑空估算（核心規則 7）', () => {
    const criteria = createDefaultSearchCriteria();
    const property = buildSampleProperty({
      comparableSales: {
        sampleCount: 2,
        medianUnitPriceWan: 40,
        periodLabel: '近 12 個月',
        dataSource: '內政部實價登錄',
      },
    });

    const res = calculateThreeScenarios(property, criteria);
    expect(res.isComparableSufficient).toBe(false);
    expect(res.reasonable.isCalculable).toBe(false);
    expect(res.reasonable.estimatedPurchasePriceWan).toBeNull();
    expect(res.reasonable.totalCostWan).toBeNull();
    expect(res.reasonable.breakdown).toBeNull();
    expect(res.reasonable.uncalculableReason).toContain('需至少 3 筆樣本');
  });
});
