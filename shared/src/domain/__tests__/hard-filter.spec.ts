import { describe, expect, it } from 'vitest';
import {
  calculateThreeScenarios,
  createDefaultSearchCriteria,
  evaluateHardFilters,
  type PropertyRecord,
} from '../../index';
import { MOCK_PHASE1_PROPERTIES } from '../../../../web/src/data/mock-properties';

function makeProperty(overrides: Partial<PropertyRecord> = {}): PropertyRecord {
  return {
    ...MOCK_PHASE1_PROPERTIES[0],
    ...overrides,
  };
}

describe('evaluateHardFilters 硬性條件過濾器', () => {
  it('總成本超過總預算時必須淘汰（規則 10、17）', () => {
    const criteria = createDefaultSearchCriteria();
    criteria.budget.totalBudgetMaxWan = 1500;
    const prop = makeProperty();

    const result = evaluateHardFilters(prop, criteria, 1520);
    expect(result.passed).toBe(false);
    expect(result.failedReasons.some((r) => r.includes('超出總預算上限'))).toBe(true);
  });

  it('完全排除頂樓時，頂樓物件必須淘汰（規則 11）', () => {
    const criteria = createDefaultSearchCriteria();
    criteria.propertySpec.floor.topFloorPolicy = 'exclude';
    const topFloorProp = makeProperty({
      floor: { current: 5, total: 5, isTopFloor: true, isGroundFloor: false, rawText: '5F/5F' },
    });

    const result = evaluateHardFilters(topFloorProp, criteria, 1400);
    expect(result.passed).toBe(false);
    expect(result.failedReasons.some((r) => r.includes('頂樓'))).toBe(true);
  });

  it('樓層缺值（isTopFloor === null）不得臆測為頂樓而誤殺，須標記待確認（規則 2、14）', () => {
    const criteria = createDefaultSearchCriteria();
    criteria.propertySpec.floor.topFloorPolicy = 'exclude';
    const missingFloorProp = makeProperty({
      floor: { current: null, total: null, isTopFloor: null, isGroundFloor: null, rawText: null },
    });

    const result = evaluateHardFilters(missingFloorProp, criteria, 1400);
    expect(result.passed).toBe(true);
    expect(result.uncertainChecks.some((c) => c.rule === 'top_floor')).toBe(true);
    expect(result.uncertainChecks[0].reason).toContain('樓層資訊未提供');
  });

  it('命中排除區域或違反必要電梯條件時必須淘汰', () => {
    const criteria = createDefaultSearchCriteria();
    criteria.location.excludedAreas = ['板橋區'];
    criteria.propertySpec.floor.elevatorPolicy = 'required';

    const prop = makeProperty({
      district: '板橋區',
      hasElevator: false,
    });

    const result = evaluateHardFilters(prop, criteria, 1400);
    expect(result.passed).toBe(false);
    expect(result.failedReasons.some((r) => r.includes('排除區域'))).toBe(true);
    expect(result.failedReasons.some((r) => r.includes('無電梯'))).toBe(true);
  });

  it('驗證 7 筆 Phase 1 Fixture 在預設 1800 萬條件下各自觸發正確規則', () => {
    const criteria = createDefaultSearchCriteria();
    const results = MOCK_PHASE1_PROPERTIES.map((prop) => {
      const scenarios = calculateThreeScenarios(prop, criteria);
      const hard = evaluateHardFilters(
        prop,
        criteria,
        scenarios.conservative.totalCostWan ?? 0,
      );
      return { prop, scenarios, hard };
    });

    // 1. 綠燈通過
    expect(results[0].scenarios.conservative.alertLevel).toBe('green');
    expect(results[0].hard.passed).toBe(true);

    // 2. 黃燈通過、跨平台不同開價
    expect(results[1].scenarios.conservative.alertLevel).toBe('yellow');
    expect(results[1].prop.askingPriceWan.hasDiscrepancy).toBe(true);
    expect(results[1].hard.passed).toBe(true);

    // 3. 紅燈通過（>95%–100%）
    expect(results[2].scenarios.conservative.alertLevel).toBe('red');
    expect(results[2].hard.passed).toBe(true);

    // 4. 超預算淘汰（開價 1750 萬但總成本 > 1800 萬）
    expect(results[3].scenarios.conservative.alertLevel).toBe('over_budget');
    expect(results[3].hard.passed).toBe(false);

    // 5. 頂樓與無電梯硬性排除
    expect(results[4].hard.passed).toBe(false);
    expect(results[4].hard.failedReasons.length).toBeGreaterThanOrEqual(2);

    // 6. 樓層缺值不誤殺，產生 uncertain
    expect(results[5].hard.passed).toBe(true);
    expect(results[5].hard.uncertainChecks.length).toBeGreaterThan(0);

    // 7. 實價樣本不足不估算合理議價 + 疑似重複
    expect(results[6].scenarios.reasonable.isCalculable).toBe(false);
    expect(results[6].prop.dedupeStatus).toBe('suspected_duplicate');
  });
});
