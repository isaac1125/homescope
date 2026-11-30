import { describe, expect, it } from 'vitest';
import { MockNaturalLanguageParser } from '../mock-nl-parser';

describe('MockNaturalLanguageParser 自然語言規則解析器', () => {
  const parser = new MockNaturalLanguageParser();

  it('正確抽取預算、縣市、行政區、房型、坪數、屋齡、頂樓／電梯硬性條件與通勤時間', async () => {
    const text =
      '總預算 1600 萬含裝潢，板橋或中和三房電梯大樓，30 坪以上、屋齡 25 年內，不要頂樓、不要一樓、不要壁癌、不要漏水，到台北車站通勤 40 分鐘內';

    const proposal = await parser.parse(text);
    expect(proposal.parserMode).toBe('mock_rule_based');
    expect(proposal.patch.totalBudgetMaxWan).toBe(1600);
    expect(proposal.patch.includeRenovation).toBe(true);
    expect(proposal.patch.cities).toContain('新北市');
    expect(proposal.patch.districts).toEqual(expect.arrayContaining(['板橋區', '中和區']));
    expect(proposal.patch.layouts).toContain('3room');
    expect(proposal.patch.minTotalPing).toBe(30);
    expect(proposal.patch.maxBuildingAge).toBe(25);
    expect(proposal.patch.elevatorPolicy).toBe('required');
    expect(proposal.patch.topFloorPolicy).toBe('exclude');
    expect(proposal.patch.groundFloorPolicy).toBe('exclude');
    expect(proposal.patch.maxOneWayMinutes).toBe(40);
    expect(proposal.patch.customConditionNotes).toEqual(
      expect.arrayContaining(['不要壁癌', '不要漏水']),
    );

    const topFloorMatch = proposal.matches.find(
      (m) => m.field === 'propertySpec.floor.topFloorPolicy',
    );
    expect(topFloorMatch?.constraintType).toBe('hard');
  });

  it('支援 3+1 房、排除區域、屋況等級與保留無法結構化文字', async () => {
    const text =
      '預算 1500 萬、新莊近捷運海山站，3+1 房要有電梯，不要豪華裝潢，排除浮洲，希望社區鄰居單純安靜';
    const proposal = await parser.parse(text);

    expect(proposal.patch.totalBudgetMaxWan).toBe(1500);
    expect(proposal.patch.acceptThreePlusOne).toBe(true);
    expect(proposal.patch.landmarks).toContain('捷運海山站');
    expect(proposal.patch.excludedAreas).toContain('浮洲');
    expect(proposal.patch.primaryGrade).toBe('B');
    expect(proposal.unrecognizedNotes.some((n) => n.includes('鄰居單純'))).toBe(true);
  });
});
