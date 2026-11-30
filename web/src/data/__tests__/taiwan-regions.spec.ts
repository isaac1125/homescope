import { describe, expect, it } from 'vitest';
import {
  buildDistrictKey,
  countSelectedDistrictsByCity,
  resolveSelectedRegions,
} from '../taiwan-regions';

describe('taiwan-regions 地區選取與跨縣市顯示工具', () => {
  it('將舊格式純行政區名稱正確還原為「縣市・行政區」並統計各縣市選取數', () => {
    const resolved = resolveSelectedRegions(
      ['新北市'],
      ['板橋區', '中和區', '永和區'],
    );
    expect(resolved.map((r) => r.label)).toEqual([
      '新北市・板橋區',
      '新北市・中和區',
      '新北市・永和區',
    ]);

    const counts = countSelectedDistrictsByCity(
      ['新北市'],
      ['板橋區', '中和區', '永和區'],
    );
    expect(counts).toEqual({ 新北市: 3 });
  });

  it('支援多縣市選取且跨縣市同名行政區（如中正區）互不衝突', () => {
    const keys = [
      buildDistrictKey('台北市', '中正區'),
      buildDistrictKey('基隆市', '中正區'),
      buildDistrictKey('新北市', '板橋區'),
    ];
    const resolved = resolveSelectedRegions(['台北市', '基隆市', '新北市'], keys);
    expect(resolved).toHaveLength(3);
    expect(resolved.map((r) => r.label)).toEqual([
      '台北市・中正區',
      '基隆市・中正區',
      '新北市・板橋區',
    ]);

    const counts = countSelectedDistrictsByCity(
      ['台北市', '基隆市', '新北市'],
      keys,
    );
    expect(counts).toEqual({ 台北市: 1, 基隆市: 1, 新北市: 1 });
  });
});
