export interface TaiwanCityOption {
  city: string;
  districts: string[];
}

export const POPULAR_CITIES = [
  '台北市',
  '新北市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '台中市',
  '台南市',
  '高雄市',
] as const;

export const TAIWAN_REGIONS: TaiwanCityOption[] = [
  {
    city: '台北市',
    districts: [
      '中正區', '大同區', '中山區', '松山區', '大安區', '萬華區',
      '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區',
    ],
  },
  {
    city: '新北市',
    districts: [
      '板橋區', '三重區', '中和區', '永和區', '新莊區', '新店區',
      '土城區', '蘆洲區', '樹林區', '汐止區', '淡水區', '林口區',
      '三峽區', '鶯歌區', '五股區', '泰山區',
    ],
  },
  {
    city: '桃園市',
    districts: [
      '桃園區', '中壢區', '八德區', '平鎮區', '龜山區', '蘆竹區',
      '大園區', '楊梅區', '龍潭區', '大溪區',
    ],
  },
  {
    city: '新竹市',
    districts: ['東區', '北區', '香山區'],
  },
  {
    city: '新竹縣',
    districts: ['竹北市', '竹東鎮', '新豐鄉', '湖口鄉', '寶山鄉'],
  },
  {
    city: '台中市',
    districts: [
      '西屯區', '北屯區', '南屯區', '西區', '北區', '南區',
      '東區', '中區', '太平區', '大里區', '烏日區', '豐原區',
    ],
  },
  {
    city: '台南市',
    districts: [
      '東區', '北區', '中西區', '安平區', '安南區', '南區',
      '永康區', '仁德區', '歸仁區', '善化區', '新市區',
    ],
  },
  {
    city: '高雄市',
    districts: [
      '左營區', '鼓山區', '三民區', '苓雅區', '前鎮區', '鳳山區',
      '楠梓區', '前金區', '新興區', '小港區', '仁武區', '橋頭區',
    ],
  },
  {
    city: '基隆市',
    districts: ['仁愛區', '信義區', '中正區', '中山區', '安樂區', '暖暖區', '七堵區'],
  },
  {
    city: '宜蘭縣',
    districts: ['宜蘭市', '羅東鎮', '礁溪鄉', '頭城鎮', '冬山鄉'],
  },
  {
    city: '苗栗縣',
    districts: ['竹南鎮', '頭份市', '苗栗市', '苑裡鎮'],
  },
  {
    city: '彰化縣',
    districts: ['彰化市', '員林市', '和美鎮', '鹿港鎮'],
  },
  {
    city: '南投縣',
    districts: ['南投市', '草屯鎮', '埔里鎮'],
  },
  {
    city: '雲林縣',
    districts: ['斗六市', '虎尾鎮', '斗南鎮'],
  },
  {
    city: '嘉義市',
    districts: ['東區', '西區'],
  },
  {
    city: '嘉義縣',
    districts: ['太保市', '朴子市', '民雄鄉'],
  },
  {
    city: '屏東縣',
    districts: ['屏東市', '潮州鎮', '東港鎮'],
  },
  {
    city: '花蓮縣',
    districts: ['花蓮市', '吉安鄉', '新城鄉'],
  },
  {
    city: '台東縣',
    districts: ['台東市', '卑南鄉'],
  },
  {
    city: '澎湖縣',
    districts: ['馬公市'],
  },
  {
    city: '金門縣',
    districts: ['金城鎮', '金湖鎮', '金寧鄉'],
  },
  {
    city: '連江縣',
    districts: ['南竿鄉', '北竿鄉'],
  },
];

export const REGION_SEP = '・';

export interface SelectedRegionItem {
  key: string;
  city: string;
  district: string;
  label: string;
}

export function buildDistrictKey(city: string, district: string): string {
  return `${city}${REGION_SEP}${district}`;
}

export function getDistrictsForCity(city: string): string[] {
  return TAIWAN_REGIONS.find((r) => r.city === city)?.districts ?? [];
}

export function getDistrictsByCities(selectedCities: string[]): Array<{
  city: string;
  district: string;
}> {
  const result: Array<{ city: string; district: string }> = [];
  for (const entry of TAIWAN_REGIONS) {
    if (selectedCities.includes(entry.city)) {
      for (const district of entry.districts) {
        result.push({ city: entry.city, district });
      }
    }
  }
  return result;
}

/**
 * 將儲存於 criteria.location.districts 的項目（支援舊格式「板橋區」與完整格式「新北市・板橋區」）
 * 解析為具備明確縣市與行政區的顯示清單。
 */
export function resolveSelectedRegions(
  cities: string[],
  districts: string[],
): SelectedRegionItem[] {
  const seen = new Set<string>();
  const items: SelectedRegionItem[] = [];

  for (const raw of districts) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (trimmed.includes(REGION_SEP)) {
      const [city, district] = trimmed.split(REGION_SEP);
      if (city && district) {
        const key = buildDistrictKey(city, district);
        if (!seen.has(key)) {
          seen.add(key);
          items.push({ key, city, district, label: key });
        }
      }
      continue;
    }

    // 相容不含縣市前綴的行政區（優先比對已選縣市，否則比對全台清單）
    const matchedInSelected = TAIWAN_REGIONS.find(
      (r) => cities.includes(r.city) && r.districts.includes(trimmed),
    );
    const matchedAny =
      matchedInSelected ??
      TAIWAN_REGIONS.find((r) => r.districts.includes(trimmed));

    if (matchedAny) {
      const key = buildDistrictKey(matchedAny.city, trimmed);
      if (!seen.has(key)) {
        seen.add(key);
        items.push({
          key,
          city: matchedAny.city,
          district: trimmed,
          label: key,
        });
      }
    }
  }

  return items;
}

export function countSelectedDistrictsByCity(
  cities: string[],
  districts: string[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of resolveSelectedRegions(cities, districts)) {
    counts[item.city] = (counts[item.city] ?? 0) + 1;
  }
  return counts;
}
