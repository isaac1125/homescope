import type {
  BuildingType,
  LayoutOption,
  SearchCriteria,
  SearchStrategyQuery,
} from '@homescope/shared';

export const DEFAULT_MAX_SEARCH_QUERIES = 4;
export const HARD_MAX_SEARCH_QUERIES = 5;

export const TAIWAN_LISTING_PLATFORM_GROUPS = {
  primary: {
    labels: ['591房屋交易', '永慶房屋', '信義房屋'],
    siteTerms: '(site:sale.591.com.tw OR site:buy.yungching.com.tw OR site:sinyi.com.tw)',
  },
  secondary: {
    labels: ['樂屋網', '好房網'],
    siteTerms: '(site:rakuya.com.tw OR site:buy.housefun.com.tw)',
  },
  broadTaiwan: {
    labels: ['591房屋交易', '永慶房屋', '信義房屋', '樂屋網', '好房網'],
    siteTerms: '(591 OR 永慶房屋 OR 信義房屋 OR 樂屋網 OR 好房網)',
  },
} as const;

const LAYOUT_LABELS: Record<LayoutOption, string> = {
  studio: '套房',
  '1room': '1房',
  '2room': '2房',
  '3room': '3房',
  '4plus': '4房以上',
};

const BUILDING_TYPE_LABELS: Record<BuildingType, string> = {
  elevator_building: '電梯大樓',
  mansion: '華廈',
  apartment: '公寓',
  townhouse: '透天',
};

interface ParsedRegionToken {
  city: string | null;
  district: string;
  display: string;
}

/**
 * 解析「新北市・板橋區」或純「板橋區」為乾淨搜尋區域字詞
 */
export function parseRegionTokens(criteria: SearchCriteria): ParsedRegionToken[] {
  const tokens: ParsedRegionToken[] = [];
  const seen = new Set<string>();

  const pushToken = (city: string | null, district: string) => {
    const cleanCity = city?.trim() || null;
    const cleanDistrict = district.trim();
    if (!cleanDistrict && !cleanCity) return;
    const display = cleanCity && cleanDistrict
      ? `${cleanCity}${cleanDistrict}`
      : cleanDistrict || cleanCity || '';
    if (!display || seen.has(display)) return;
    seen.add(display);
    tokens.push({ city: cleanCity, district: cleanDistrict, display });
  };

  for (const raw of criteria.location.districts) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/[・·/\s]+/).filter(Boolean);
    if (parts.length >= 2) {
      pushToken(parts[0], parts[1]);
    } else {
      const defaultCity =
        criteria.location.cities.length === 1 ? criteria.location.cities[0] : null;
      pushToken(defaultCity, trimmed);
    }
  }

  for (const raw of criteria.location.townships) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const defaultCity =
      criteria.location.cities.length === 1 ? criteria.location.cities[0] : null;
    pushToken(defaultCity, trimmed);
  }

  if (tokens.length === 0) {
    for (const city of criteria.location.cities) {
      pushToken(city, '');
    }
  }

  return tokens;
}

function buildBudgetQueryPhrase(criteria: SearchCriteria): string {
  // 開價通常高於目標成交價約 8%~15%，查詢開價範圍避免漏掉可議價物件，但仍限制於合理上緣
  const targetPurchaseMax =
    criteria.budget.purchasePriceMaxWan && criteria.budget.purchasePriceMaxWan > 0
      ? criteria.budget.purchasePriceMaxWan
      : Math.round(criteria.budget.totalBudgetMaxWan * 0.85);
  const askingUpperHint = Math.min(
    Math.round(criteria.budget.totalBudgetMaxWan * 1.05),
    Math.round(targetPurchaseMax * 1.12),
  );
  return `${askingUpperHint}萬以下`;
}

function buildLayoutQueryPhrase(criteria: SearchCriteria): string {
  const labels = criteria.propertySpec.layouts
    .map((key) => LAYOUT_LABELS[key])
    .filter(Boolean);
  if (labels.length === 0) return '住宅';
  return labels.slice(0, 2).join(' ');
}

function buildPropertyFeaturePhrase(criteria: SearchCriteria): string {
  const parts: string[] = [];

  if (criteria.propertySpec.floor.elevatorPolicy === 'required') {
    parts.push('電梯');
  }
  const typeLabels = criteria.propertySpec.buildingTypes
    .map((key) => BUILDING_TYPE_LABELS[key])
    .filter(Boolean);
  if (typeLabels.length > 0) {
    parts.push(typeLabels.slice(0, 2).join(' '));
  }
  if (
    criteria.propertySpec.minTotalPing !== null &&
    criteria.propertySpec.maxTotalPing !== null
  ) {
    parts.push(
      `${criteria.propertySpec.minTotalPing}-${criteria.propertySpec.maxTotalPing}坪`,
    );
  } else if (criteria.propertySpec.minTotalPing !== null) {
    parts.push(`${criteria.propertySpec.minTotalPing}坪以上`);
  }
  if (criteria.propertySpec.parkingRequired === 'required') {
    parts.push('含車位');
  }
  return parts.join(' ');
}

function buildExclusionPhrase(criteria: SearchCriteria): string {
  const terms: string[] = [];
  if (criteria.propertySpec.floor.topFloorPolicy === 'exclude') {
    terms.push('-頂樓加蓋');
  }
  for (const excluded of criteria.location.excludedAreas.slice(0, 3)) {
    const clean = excluded.trim();
    if (clean) {
      terms.push(`-${clean}`);
    }
  }
  return terms.join(' ');
}

/**
 * Step 1 & 2：多組互補搜尋策略產生器
 * 嚴格遵守 PRD 第 3 節：不可只用一組查詢，拆分為 2~4 組互補查詢涵蓋台灣公開房源平台。
 */
export function planSearchQueries(
  criteria: SearchCriteria,
  options?: { maxQueries?: number },
): SearchStrategyQuery[] {
  const requestedMax = options?.maxQueries ?? DEFAULT_MAX_SEARCH_QUERIES;
  const maxQueries = Math.max(
    2,
    Math.min(HARD_MAX_SEARCH_QUERIES, Math.floor(requestedMax)),
  );

  const regions = parseRegionTokens(criteria);
  const primaryAreas =
    regions.length > 0 ? regions.slice(0, 2).map((r) => r.display) : ['台灣'];
  const secondaryAreas =
    regions.length > 2
      ? regions.slice(2, 5).map((r) => r.display)
      : primaryAreas;

  const budgetPhrase = buildBudgetQueryPhrase(criteria);
  const layoutPhrase = buildLayoutQueryPhrase(criteria);
  const featurePhrase = buildPropertyFeaturePhrase(criteria);
  const exclusionPhrase = buildExclusionPhrase(criteria);
  const landmarks = criteria.location.landmarks
    .map((item) => item.trim())
    .filter(Boolean);
  const conditionHint =
    criteria.conditionSpec.primaryGrade === 'A'
      ? '裝潢 可直接入住'
      : criteria.conditionSpec.primaryGrade === 'B'
        ? '屋況佳 採光'
        : '';

  const strategies: SearchStrategyQuery[] = [];

  // 策略 1：主力房仲與最大流量平台（591、永慶、信義）— 核心區域精準查詢
  strategies.push({
    id: 'strategy-primary-platforms',
    label: '主力平台精準查詢（591／永慶／信義）',
    query: [
      primaryAreas.join(' '),
      layoutPhrase,
      featurePhrase,
      budgetPhrase,
      '售屋 買房',
      exclusionPhrase,
      TAIWAN_LISTING_PLATFORM_GROUPS.primary.siteTerms,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
    targetPlatforms: [...TAIWAN_LISTING_PLATFORM_GROUPS.primary.labels],
    areaFocus: primaryAreas,
    rationale: `優先鎖定 ${primaryAreas.join('、')} 之主力公開平台（591、永慶房屋、信義房屋），比對符合 ${layoutPhrase} 與 ${budgetPhrase} 之出售中物件。`,
  });

  // 策略 2：跨平台互補查詢（樂屋網、好房網）— 補足次要區段與不同開價來源
  strategies.push({
    id: 'strategy-secondary-platforms',
    label: '跨平台互補查詢（樂屋網／好房網）',
    query: [
      secondaryAreas.join(' '),
      layoutPhrase,
      criteria.propertySpec.floor.elevatorPolicy === 'required' ? '電梯' : '',
      budgetPhrase,
      '買房 出售',
      exclusionPhrase,
      TAIWAN_LISTING_PLATFORM_GROUPS.secondary.siteTerms,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
    targetPlatforms: [...TAIWAN_LISTING_PLATFORM_GROUPS.secondary.labels],
    areaFocus: secondaryAreas,
    rationale: `延伸檢索樂屋網與好房網，覆蓋 ${secondaryAreas.join('、')} 以利跨平台比對不同開價與減少單一平台盲區。`,
  });

  // 策略 3：捷運／地標／通勤或屋況導向查詢
  if (landmarks.length > 0) {
    const landmarkFocus = landmarks.slice(0, 2);
    strategies.push({
      id: 'strategy-landmark-commute',
      label: '捷運與重點地標生活圈查詢',
      query: [
        primaryAreas[0],
        landmarkFocus.join(' '),
        layoutPhrase,
        budgetPhrase,
        conditionHint,
        '售屋',
        TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.siteTerms,
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      targetPlatforms: [...TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.labels],
      areaFocus: landmarkFocus,
      rationale: `針對指定地標（${landmarkFocus.join('、')}）周邊生活圈交叉搜尋，提高通勤可達性與實住匹配度。`,
    });
  } else {
    const cityFallback =
      criteria.location.cities.slice(0, 2).join(' ') || primaryAreas[0];
    strategies.push({
      id: 'strategy-condition-spec',
      label: '屋況與房屋類型導向查詢',
      query: [
        cityFallback,
        secondaryAreas.join(' '),
        layoutPhrase,
        featurePhrase,
        conditionHint || '屋齡 社區',
        budgetPhrase,
        '售屋',
        TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.siteTerms,
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      targetPlatforms: [...TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.labels],
      areaFocus: secondaryAreas,
      rationale: `以房屋類型與屋況偏好（${criteria.conditionSpec.primaryGrade} 級屋況）交叉檢索，補齊未標示特定地標的合適社區物件。`,
    });
  }

  // 策略 4：鄰近區域或通勤彈性擴展查詢（僅在使用者允許鄰近區／拉長通勤或區域數 > 2 時加入）
  if (
    maxQueries >= 4 &&
    (criteria.location.acceptAdjacentDistricts ||
      criteria.location.commute.willingToExtendForBetterValue ||
      regions.length > 2)
  ) {
    const commuteDest = criteria.location.commute.destination.trim();
    const adjacentAreas =
      regions.length > 2 ? regions.slice(1, 4).map((r) => r.display) : primaryAreas;
    strategies.push({
      id: 'strategy-adjacent-commute-flex',
      label: '鄰近生活圈與通勤彈性互補查詢',
      query: [
        adjacentAreas.join(' '),
        commuteDest ? `通勤${commuteDest}` : '',
        '鄰近捷運',
        layoutPhrase,
        budgetPhrase,
        '出售',
        TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.siteTerms,
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      targetPlatforms: [...TAIWAN_LISTING_PLATFORM_GROUPS.broadTaiwan.labels],
      areaFocus: adjacentAreas,
      rationale:
        '使用者允許鄰近區域或適度拉長通勤換取較佳屋況與預算空間，因此追加一組鄰近生活圈查詢（所有結果仍嚴格套用硬性條件過濾）。',
    });
  }

  return strategies.slice(0, maxQueries);
}
