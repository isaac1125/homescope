import { describe, expect, it } from 'vitest';
import {
  createDefaultSearchCriteria,
  MAX_FREE_TEXT_LENGTH,
  validateSearchCriteria,
} from '../../index';

describe('validateSearchCriteria 條件驗證', () => {
  it('預設條件通過所有驗證', () => {
    const result = validateSearchCriteria(createDefaultSearchCriteria());
    expect(result.valid).toBe(true);
    expect(result.errorList).toHaveLength(0);
  });

  it('偵測總預算 <= 0、手動成交價大於總預算、最低坪數大於最高坪數與字數超限', () => {
    const c = createDefaultSearchCriteria();
    c.budget.totalBudgetMaxWan = 0;
    c.budget.purchasePriceMode = 'manual';
    c.budget.purchasePriceMaxWan = 2000;
    c.propertySpec.minTotalPing = 40;
    c.propertySpec.maxTotalPing = 30;
    c.location.cities = [];
    c.location.landmarks = [];
    c.freeTextInput = '測'.repeat(MAX_FREE_TEXT_LENGTH + 1);

    const result = validateSearchCriteria(c);
    expect(result.valid).toBe(false);
    expect(result.errors['budget.totalBudgetMaxWan']).toBeTruthy();
    expect(result.errors['propertySpec.maxTotalPing']).toBeTruthy();
    expect(result.errors['location.cities']).toBeTruthy();
    expect(result.errors['freeTextInput']).toBeTruthy();
  });

  it('手動成交價大於總購屋預算時回傳繁中提示', () => {
    const c = createDefaultSearchCriteria();
    c.budget.totalBudgetMaxWan = 1500;
    c.budget.purchasePriceMode = 'manual';
    c.budget.purchasePriceMaxWan = 1600;

    const result = validateSearchCriteria(c);
    expect(result.valid).toBe(false);
    expect(result.errors['budget.purchasePriceMaxWan']).toContain('不得大於總購屋預算上限');
  });
});
