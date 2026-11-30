import type {
  DecorationAssessmentSummary,
  DecorationEvidenceItem,
  LocationPrecision,
  PropertyRecord,
  PropertyRiskItem,
  PropertySourceSummary,
} from '@homescope/shared';
import type { RawSearchCandidate } from './types';

export function detectPlatform(
  url: string,
  titleHint?: string | null,
): { platform: PropertySourceSummary['platform']; platformLabel: string } {
  const target = `${url} ${titleHint ?? ''}`.toLowerCase();
  if (target.includes('591.com.tw') || target.includes('591房屋') || target.includes('591')) {
    return { platform: '591', platformLabel: '591房屋交易' };
  }
  if (target.includes('yungching.com.tw') || target.includes('永慶')) {
    return { platform: 'yungching', platformLabel: '永慶房屋' };
  }
  if (target.includes('sinyi.com.tw') || target.includes('信義房屋')) {
    return { platform: 'sinyi', platformLabel: '信義房屋' };
  }
  if (target.includes('rakuya.com.tw') || target.includes('樂屋網')) {
    return { platform: 'rakuya', platformLabel: '樂屋網' };
  }
  if (target.includes('housefun.com.tw') || target.includes('好房網')) {
    return { platform: 'housefun', platformLabel: '好房網' };
  }
  return { platform: 'other', platformLabel: '公開房源平台' };
}

function buildDeterministicId(prefix: string, seed: string): string {
  // 平台無關確定性雙 32-bit FNV-1a 雜湊（同時相容 Node 與 Web Standard Serverless Runtime）
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i += 1) {
    const code = seed.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex =
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0');
  return `${prefix}-${hex.slice(0, 12)}`;
}

function determineLocationPrecision(candidate: RawSearchCandidate): LocationPrecision {
  if (candidate.addressText) {
    if (/\d+號/.test(candidate.addressText)) {
      return 'exact_address';
    }
    return 'street_or_landmark';
  }
  if (candidate.district || candidate.city) {
    return 'district_only';
  }
  return 'unknown';
}

function buildLayoutRawText(candidate: RawSearchCandidate): string | null {
  if (candidate.layoutRawText) return candidate.layoutRawText;
  if (candidate.rooms === null) return null;
  const parts = [`${candidate.rooms}房`];
  if (candidate.livingRooms !== null) parts.push(`${candidate.livingRooms}廳`);
  if (candidate.bathrooms !== null) parts.push(`${candidate.bathrooms}衛`);
  return parts.join('');
}

function buildFloorRawText(candidate: RawSearchCandidate): string | null {
  if (candidate.floorRawText) return candidate.floorRawText;
  if (candidate.floorCurrent !== null && candidate.floorTotal !== null) {
    return `${candidate.floorCurrent}F/${candidate.floorTotal}F`;
  }
  if (candidate.floorCurrent !== null) {
    return `${candidate.floorCurrent}F（總樓層未提供）`;
  }
  return null;
}

function buildDecorationAssessment(
  candidate: RawSearchCandidate,
): DecorationAssessmentSummary {
  const evidences: DecorationEvidenceItem[] = [];
  if (candidate.decorationDescriptionRaw) {
    evidences.push({
      text: candidate.decorationDescriptionRaw,
      evidenceType: 'agent_claim',
      sourceLabel: '刊登原始裝潢描述',
    });
  }
  if (candidate.conditionDescriptionRaw) {
    evidences.push({
      text: candidate.conditionDescriptionRaw,
      evidenceType: 'agent_claim',
      sourceLabel: '刊登原始屋況描述',
    });
  }

  if (evidences.length === 0) {
    evidences.push({
      text: '公開搜尋結果未提供裝潢與屋況描述，無法評估實際裝修程度，須現場看屋確認。',
      evidenceType: 'unverified',
    });
  }

  const combinedDesc = `${candidate.decorationDescriptionRaw ?? ''} ${candidate.conditionDescriptionRaw ?? ''}`;
  // 僅根據房仲公開文案與屋齡給出保守的預設屋況分級，一律標記需現場確認，絕不將廣告等同驗屋結論（規則 4）
  if (
    candidate.decorationDescriptionRaw === null &&
    candidate.conditionDescriptionRaw === null
  ) {
    return {
      level: 5,
      label: '資訊不足，待現場確認',
      estimatedConditionGrade: 'B',
      note: '公開來源缺少裝潢與屋況資訊，暫以 B 級實用整理估算，請於看屋後調整單件修繕費。',
      evidences,
    };
  }

  if (/毛胚|原始屋況|需翻修|需大整理|老舊/.test(combinedDesc)) {
    return {
      level: 4,
      label: '疑似需完整翻修（依刊登描述，待現場確認）',
      estimatedConditionGrade: 'D',
      note: '刊登文案提及原始屋況或需翻修，建議預留完整管線與基礎工程預算。',
      evidences,
    };
  }

  if (candidate.buildingAgeYears !== null && candidate.buildingAgeYears >= 30) {
    return {
      level: 3,
      label: '中度基礎整修評估（老屋屋齡，待現場查驗管線）',
      estimatedConditionGrade: 'C',
      note: '屋齡較高，即使刊登文案宣稱有裝潢，仍建議審慎預估水電管線與防水費用。',
      evidences,
    };
  }

  return {
    level: 2,
    label: '局部實用整理評估（刊登宣稱僅供參考，非驗屋結論）',
    estimatedConditionGrade: 'B',
    note: '廣告文案屬「房仲宣稱」，實際防水、管線與牆面狀況須現場查驗確認。',
    evidences,
  };
}

function collectMissingFields(candidate: RawSearchCandidate): string[] {
  const missing: string[] = [];
  if (candidate.askingPriceWan === null) missing.push('開價');
  if (candidate.district === null && candidate.addressText === null) missing.push('行政區／地址');
  if (candidate.rooms === null && candidate.layoutRawText === null) missing.push('格局');
  if (candidate.totalPing === null) missing.push('總坪數');
  if (candidate.mainBuildingPing === null) missing.push('主建物坪數');
  if (candidate.buildingAgeYears === null) missing.push('屋齡');
  if (candidate.floorCurrent === null || candidate.floorTotal === null) missing.push('樓層／總樓層');
  if (candidate.hasElevator === null) missing.push('電梯資訊');
  if (candidate.hasParking === null) missing.push('車位資訊');
  if (candidate.publishedAt === null) missing.push('刊登／更新日期');
  return missing;
}

/**
 * Step 4：欄位標準化與缺值保護（核心規則 2、4、7、11、14、20）
 * - 未明確出現的數值一律維持 null，絕不補 0 或推測頂樓
 * - 實價登錄未查詢前 sampleCount = 0、medianUnitPriceWan = null，確保合理議價情境不憑空捏造
 */
export function normalizeSearchCandidate(candidate: RawSearchCandidate): PropertyRecord {
  const { platform, platformLabel } = detectPlatform(
    candidate.sourceUrl,
    candidate.sourceTitle ?? candidate.originalTitle,
  );

  // 核心規則 11 & 14：缺少樓層或總樓層時 isTopFloor 強制為 null，絕不臆測是否頂樓
  const isTopFloor: boolean | null =
    candidate.floorCurrent !== null && candidate.floorTotal !== null
      ? candidate.floorCurrent === candidate.floorTotal
      : null;

  const isGroundFloor: boolean | null =
    candidate.floorCurrent !== null ? candidate.floorCurrent === 1 : null;

  const canonicalTitle =
    candidate.originalTitle ??
    candidate.sourceTitle ??
    `${candidate.city ?? ''}${candidate.district ?? ''}公開房源（標題未提供）`.trim();

  const missingFields = collectMissingFields(candidate);
  const totalTrackedFields = 10;
  const dataCompletenessScore = Math.max(
    0,
    Math.round(((totalTrackedFields - missingFields.length) / totalTrackedFields) * 100),
  );

  const sourceId = buildDeterministicId('src', `${candidate.sourceUrl}::${candidate.matchedQueryId}`);
  const propertyId = buildDeterministicId('live', candidate.sourceUrl);

  const sourceSummary: PropertySourceSummary = {
    sourceId,
    platform,
    platformLabel,
    askingPriceWan: candidate.askingPriceWan,
    originalTitle: canonicalTitle,
    originalUrl: candidate.sourceUrl,
    fetchedAt: candidate.fetchedAt,
    publishedAt: candidate.publishedAt,
    // Step 6 尚未驗證前，預設為「搜尋結果可見，尚未確認是否在售」（核心規則 5）
    sourceListingStatus: 'search_visible_unverified',
  };

  const risks: PropertyRiskItem[] = [];
  if (isTopFloor === null) {
    risks.push({
      category: '樓層資訊',
      title: '樓層／總樓層資訊不完整',
      severity: 'medium',
      status: 'to_be_verified',
      evidenceType: 'unverified',
      detail: '公開來源未同時揭露所在樓層與總樓層，無法判斷是否為頂樓，看屋前務必向房仲確認。',
    });
  }
  if (candidate.buildingAgeYears !== null && candidate.buildingAgeYears >= 25) {
    risks.push({
      category: '屋齡與管線',
      title: `屋齡約 ${candidate.buildingAgeYears} 年，建議查驗水電管線與防水`,
      severity: 'medium',
      status: 'to_be_verified',
      evidenceType: 'documented',
      detail: '高屋齡物件之冷熱水管、電線迴路與浴室防水可能屆齡更新，建議列入現場查核重點。',
    });
  }
  if (candidate.mainBuildingPing === null && candidate.totalPing !== null) {
    risks.push({
      category: '坪數結構',
      title: '主建物坪數未提供',
      severity: 'low',
      status: 'to_be_verified',
      evidenceType: 'unverified',
      detail: '來源僅提供總坪數而未列出主建物坪數，實際室內使用面積與公設比待調閱權狀確認。',
    });
  }

  const questionsToVerify: string[] = [
    '請問目前此物件是否仍在售、最新屋主底價與刊登更新日期為何？',
  ];
  if (isTopFloor === null) {
    questionsToVerify.push('請問實際所在樓層與建築總樓層各為幾樓？是否為頂樓或含頂樓加蓋？');
  }
  if (candidate.hasElevator === null) {
    questionsToVerify.push('請問社區是否有電梯及目前每月管理費金額？');
  }
  if (candidate.mainBuildingPing === null) {
    questionsToVerify.push('請問權狀上的主建物坪數、附屬建物坪數與公設比為何？');
  }
  questionsToVerify.push('近五年是否有漏水、壁癌修繕紀錄或全室水電管線重拉？');

  const isThreePlusOne = Boolean(
    candidate.layoutRawText && /3\s*\+\s*1/.test(candidate.layoutRawText),
  );

  return {
    propertyId,
    canonicalTitle,
    isMockFixture: false,
    fixtureScenarioTag: '公開房源搜尋結果',
    city: candidate.city,
    district: candidate.district,
    addressText: candidate.addressText,
    locationPrecision: determineLocationPrecision(candidate),
    askingPriceWan: {
      min: candidate.askingPriceWan,
      max: candidate.askingPriceWan,
      primary: candidate.askingPriceWan,
      hasDiscrepancy: false,
    },
    layout: {
      rooms: candidate.rooms,
      livingRooms: candidate.livingRooms,
      bathrooms: candidate.bathrooms,
      isThreePlusOne,
      rawText: buildLayoutRawText(candidate),
    },
    area: {
      totalPing: candidate.totalPing,
      mainBuildingPing: candidate.mainBuildingPing,
      attachedPing: candidate.attachedPing,
      parkingPing: candidate.parkingPing,
    },
    buildingAgeYears: candidate.buildingAgeYears,
    floor: {
      current: candidate.floorCurrent,
      total: candidate.floorTotal,
      isTopFloor,
      isGroundFloor,
      rawText: buildFloorRawText(candidate),
    },
    buildingType: candidate.buildingType,
    hasElevator: candidate.hasElevator,
    parking: {
      hasParking: candidate.hasParking,
      type: candidate.parkingType,
      rawText:
        candidate.parkingType ??
        (candidate.hasParking === true
          ? '含車位（型態未提供）'
          : candidate.hasParking === false
            ? '無車位'
            : null),
    },
    balcony: candidate.balcony,
    managementFeeMonthly: candidate.managementFeeMonthly,
    listingStatus: 'search_visible_unverified',
    dedupeStatus: 'unique',
    suspectedDuplicateNote: null,
    sourcesSummary: [sourceSummary],
    comparableSales: {
      sampleCount: 0,
      medianUnitPriceWan: null,
      periodLabel: 'Phase 2 尚未串接實價登錄',
      dataSource: '內政部實價登錄（待串接）',
    },
    decorationAssessment: buildDecorationAssessment(candidate),
    risks,
    commuteSummary: {
      nearestStation: candidate.transportationRaw,
      estimatedMinutes: null,
      isEstimated: false,
      note: candidate.transportationRaw
        ? `來源交通資訊：${candidate.transportationRaw}（實際通勤時間須待地圖定位計算）`
        : '交通與通勤時間未提供',
    },
    pros: [],
    questionsToVerify,
    lastFetchedAt: candidate.fetchedAt,
    publishedAt: candidate.publishedAt,
    decorationDescriptionRaw: candidate.decorationDescriptionRaw,
    conditionDescriptionRaw: candidate.conditionDescriptionRaw,
    transportationRaw: candidate.transportationRaw,
    photos: candidate.photoUrls,
    missingFields,
    dataCompletenessScore,
  };
}
