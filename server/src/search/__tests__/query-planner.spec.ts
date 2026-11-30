import { describe, expect, it } from 'vitest';
import { createDefaultSearchCriteria } from '@homescope/shared';
import { planSearchQueries, parseRegionTokens } from '../query-planner';

describe('query-planner（Step 1 & 2 多組搜尋策略產生器）', () => {
  it('將結構化條件拆分為多組互補搜尋查詢，涵蓋台灣主要公開平台且不只一組', () => {
    const criteria = createDefaultSearchCriteria();
    const strategies = planSearchQueries(criteria);

    expect(strategies.length).toBeGreaterThanOrEqual(3);
    expect(strategies.length).toBeLessThanOrEqual(4);

    const uniqueQueries = new Set(strategies.map((s) => s.query));
    expect(uniqueQueries.size).toBe(strategies.length);

    const allPlatforms = strategies.flatMap((s) => s.targetPlatforms);
    expect(allPlatforms).toContain('591房屋交易');
    expect(allPlatforms).toContain('永慶房屋');
    expect(allPlatforms).toContain('信義房屋');
    expect(allPlatforms).toContain('樂屋網');
    expect(allPlatforms).toContain('好房網');

    // 每組策略都應有清楚理由與地標／區域焦點
    for (const st of strategies) {
      expect(st.rationale.length).toBeGreaterThan(10);
      expect(st.query.length).toBeGreaterThan(10);
    }
  });

  it('正確解析「縣市・行政區」格式並帶入排除區域與不接受頂樓條件', () => {
    const criteria = createDefaultSearchCriteria();
    criteria.location.cities = ['新北市', '桃園市'];
    criteria.location.districts = ['新北市・板橋區', '桃園市・桃園區'];
    criteria.location.excludedAreas = ['林口區'];
    criteria.propertySpec.floor.topFloorPolicy = 'exclude';

    const tokens = parseRegionTokens(criteria);
    expect(tokens.map((t) => t.display)).toEqual(['新北市板橋區', '桃園市桃園區']);

    const strategies = planSearchQueries(criteria);
    expect(strategies[0].query).toContain('新北市板橋區');
    expect(strategies[0].query).toContain('-林口區');
    expect(strategies[0].query).toContain('-頂樓加蓋');
  });

  it('遵守 maxQueries 上限保護 Google AI Studio Free Tier 額度，且至少維持 2 組互補查詢', () => {
    const criteria = createDefaultSearchCriteria();
    expect(planSearchQueries(criteria, { maxQueries: 2 })).toHaveLength(2);
    expect(planSearchQueries(criteria, { maxQueries: 1 })).toHaveLength(2);
    expect(planSearchQueries(criteria, { maxQueries: 99 }).length).toBeLessThanOrEqual(5);
  });
});
