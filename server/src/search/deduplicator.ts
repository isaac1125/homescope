import type { PropertyRecord, PropertySourceSummary } from '@homescope/shared';
import { normalizeUrlForWhitelist } from './gemini-search-client';

function normalizeTextToken(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[台臺]/g, '台')
    .replace(/[\s・·\-_—–,，。、!！?？()（）【】[\]「」『』/|｜★☆♥●◆]/g, '')
    .trim();
}

function extractBigrams(text: string): Set<string> {
  const clean = normalizeTextToken(text);
  const result = new Set<string>();
  if (clean.length < 2) {
    if (clean.length === 1) result.add(clean);
    return result;
  }
  for (let i = 0; i < clean.length - 1; i += 1) {
    result.add(clean.slice(i, i + 2));
  }
  return result;
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = extractBigrams(a);
  const setB = extractBigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

interface SimilarityAssessment {
  relation: 'exact_url' | 'confident_same' | 'suspected_duplicate' | 'distinct';
  score: number;
  reasons: string[];
}

export function comparePropertiesForDedupe(
  a: PropertyRecord,
  b: PropertyRecord,
): SimilarityAssessment {
  // 1. 先比對是否存在完全相同之正規化來源 URL
  const urlsA = new Set(
    a.sourcesSummary
      .map((s) => normalizeUrlForWhitelist(s.originalUrl))
      .filter((u): u is string => Boolean(u)),
  );
  for (const s of b.sourcesSummary) {
    const norm = normalizeUrlForWhitelist(s.originalUrl);
    if (norm && urlsA.has(norm)) {
      return {
        relation: 'exact_url',
        score: 1,
        reasons: ['來源網址完全相同'],
      };
    }
  }

  // 2. 硬性互斥條件：若兩者皆明確提供且明顯不同，則視為不同物件
  if (
    a.city &&
    b.city &&
    normalizeTextToken(a.city) !== normalizeTextToken(b.city)
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }
  if (
    a.district &&
    b.district &&
    normalizeTextToken(a.district) !== normalizeTextToken(b.district)
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }
  if (
    a.floor.current !== null &&
    b.floor.current !== null &&
    a.floor.current !== b.floor.current
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }
  if (
    a.floor.total !== null &&
    b.floor.total !== null &&
    Math.abs(a.floor.total - b.floor.total) > 1
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }
  if (
    a.layout.rooms !== null &&
    b.layout.rooms !== null &&
    a.layout.rooms !== b.layout.rooms
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }
  if (
    a.area.totalPing !== null &&
    b.area.totalPing !== null &&
    Math.abs(a.area.totalPing - b.area.totalPing) > 3
  ) {
    return { relation: 'distinct', score: 0, reasons: [] };
  }

  // 3. 加權相似度評分（地址/路段、坪數、樓層、格局、開價、標題）
  let score = 0;
  let strongSignals = 0;
  const reasons: string[] = [];

  if (
    a.district &&
    b.district &&
    normalizeTextToken(a.district) === normalizeTextToken(b.district)
  ) {
    score += 0.12;
    reasons.push(`同行政區（${a.district}）`);
  }

  // 地址／社區／路段比對
  if (a.addressText && b.addressText) {
    const addrA = normalizeTextToken(a.addressText);
    const addrB = normalizeTextToken(b.addressText);
    const addrSim = jaccardSimilarity(addrA, addrB);
    if (addrA === addrB || addrA.includes(addrB) || addrB.includes(addrA)) {
      score += 0.34;
      strongSignals += 1;
      reasons.push(`地址／路段相符（${a.addressText}）`);
    } else if (addrSim >= 0.45) {
      score += 0.22;
      reasons.push('地址／路段高度相似');
    }
  }

  // 總坪數比對
  if (a.area.totalPing !== null && b.area.totalPing !== null) {
    const diff = Math.abs(a.area.totalPing - b.area.totalPing);
    if (diff <= 0.6) {
      score += 0.24;
      strongSignals += 1;
      reasons.push(`總坪數幾乎一致（${a.area.totalPing} 坪 vs ${b.area.totalPing} 坪）`);
    } else if (diff <= 1.5) {
      score += 0.16;
      reasons.push(`總坪數相近（差距 ${Math.round(diff * 10) / 10} 坪）`);
    }
  }

  // 樓層與總樓層比對
  if (
    a.floor.current !== null &&
    b.floor.current !== null &&
    a.floor.current === b.floor.current
  ) {
    if (
      a.floor.total !== null &&
      b.floor.total !== null &&
      a.floor.total === b.floor.total
    ) {
      score += 0.22;
      strongSignals += 1;
      reasons.push(`樓層完全一致（${a.floor.current}F/${a.floor.total}F）`);
    } else {
      score += 0.12;
      reasons.push(`所在樓層一致（${a.floor.current}F）`);
    }
  }

  // 格局房數比對
  if (a.layout.rooms !== null && b.layout.rooms !== null && a.layout.rooms === b.layout.rooms) {
    score += 0.08;
    reasons.push(`同為 ${a.layout.rooms} 房`);
  }

  // 開價區間比對（跨平台同物件常有 3%~10% 價差）
  if (
    a.askingPriceWan.primary !== null &&
    b.askingPriceWan.primary !== null &&
    Math.max(a.askingPriceWan.primary, b.askingPriceWan.primary) > 0
  ) {
    const maxP = Math.max(a.askingPriceWan.primary, b.askingPriceWan.primary);
    const ratioDiff = Math.abs(a.askingPriceWan.primary - b.askingPriceWan.primary) / maxP;
    if (ratioDiff <= 0.08) {
      score += 0.12;
      reasons.push('開價區間接近');
    } else if (ratioDiff <= 0.15) {
      score += 0.06;
    }
  }

  // 標題相似度
  const titleSim = jaccardSimilarity(a.canonicalTitle, b.canonicalTitle);
  if (titleSim >= 0.55) {
    score += 0.16;
    reasons.push('刊登標題高度相似');
  } else if (titleSim >= 0.35) {
    score += 0.08;
  }

  // 判定門檻：須至少具備 2 項以上強特徵（如地址 + 坪數、或坪數 + 精確樓層）且總分 >= 0.78 才安全合併；
  // 否則若有高度相似（>= 0.48）僅標記「疑似重複」供使用者比對，絕不武斷合併（核心規則 19）
  if (score >= 0.78 && strongSignals >= 2) {
    return { relation: 'confident_same', score, reasons };
  }
  if (score >= 0.48) {
    return { relation: 'suspected_duplicate', score, reasons };
  }
  return { relation: 'distinct', score, reasons };
}

function mergeTwoProperties(
  base: PropertyRecord,
  incoming: PropertyRecord,
): PropertyRecord {
  const existingUrls = new Set(
    base.sourcesSummary
      .map((s) => normalizeUrlForWhitelist(s.originalUrl))
      .filter((u): u is string => Boolean(u)),
  );
  const mergedSources: PropertySourceSummary[] = [...base.sourcesSummary];
  for (const src of incoming.sourcesSummary) {
    const norm = normalizeUrlForWhitelist(src.originalUrl);
    if (!norm || !existingUrls.has(norm)) {
      mergedSources.push(src);
      if (norm) existingUrls.add(norm);
    }
  }

  const allPrices = mergedSources
    .map((s) => s.askingPriceWan)
    .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0);
  const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : base.askingPriceWan.min ?? incoming.askingPriceWan.min;
  const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : base.askingPriceWan.max ?? incoming.askingPriceWan.max;
  const hasDiscrepancy =
    minPrice !== null && maxPrice !== null && Math.abs(maxPrice - minPrice) >= 1;

  // 僅用另一筆來源「確實提供」的欄位補齊目前為 null 的欄位（絕不憑空捏造，只是合併同物件各平台已揭露欄位）
  const floorCurrent = base.floor.current ?? incoming.floor.current;
  const floorTotal = base.floor.total ?? incoming.floor.total;
  const isTopFloor =
    floorCurrent !== null && floorTotal !== null ? floorCurrent === floorTotal : null;
  const isGroundFloor = floorCurrent !== null ? floorCurrent === 1 : null;

  const mergedPhotos = Array.from(
    new Set([...(base.photos ?? []), ...(incoming.photos ?? [])]),
  ).slice(0, 8);

  const latestFetchedAt =
    base.lastFetchedAt >= incoming.lastFetchedAt
      ? base.lastFetchedAt
      : incoming.lastFetchedAt;

  return {
    ...base,
    city: base.city ?? incoming.city,
    district: base.district ?? incoming.district,
    addressText: base.addressText ?? incoming.addressText,
    locationPrecision:
      base.locationPrecision === 'exact_address' || incoming.locationPrecision === 'exact_address'
        ? 'exact_address'
        : base.locationPrecision === 'street_or_landmark' || incoming.locationPrecision === 'street_or_landmark'
          ? 'street_or_landmark'
          : base.locationPrecision,
    askingPriceWan: {
      min: minPrice,
      max: maxPrice,
      primary: minPrice,
      hasDiscrepancy,
    },
    layout: {
      rooms: base.layout.rooms ?? incoming.layout.rooms,
      livingRooms: base.layout.livingRooms ?? incoming.layout.livingRooms,
      bathrooms: base.layout.bathrooms ?? incoming.layout.bathrooms,
      isThreePlusOne: base.layout.isThreePlusOne || incoming.layout.isThreePlusOne,
      rawText: base.layout.rawText ?? incoming.layout.rawText,
    },
    area: {
      totalPing: base.area.totalPing ?? incoming.area.totalPing,
      mainBuildingPing: base.area.mainBuildingPing ?? incoming.area.mainBuildingPing,
      attachedPing: base.area.attachedPing ?? incoming.area.attachedPing,
      parkingPing: base.area.parkingPing ?? incoming.area.parkingPing,
    },
    buildingAgeYears: base.buildingAgeYears ?? incoming.buildingAgeYears,
    floor: {
      current: floorCurrent,
      total: floorTotal,
      isTopFloor,
      isGroundFloor,
      rawText:
        base.floor.rawText ??
        incoming.floor.rawText ??
        (floorCurrent !== null && floorTotal !== null
          ? `${floorCurrent}F/${floorTotal}F`
          : null),
    },
    buildingType: base.buildingType ?? incoming.buildingType,
    hasElevator: base.hasElevator ?? incoming.hasElevator,
    parking: {
      hasParking: base.parking.hasParking ?? incoming.parking.hasParking,
      type: base.parking.type ?? incoming.parking.type,
      rawText: base.parking.rawText ?? incoming.parking.rawText,
    },
    balcony: base.balcony ?? incoming.balcony,
    managementFeeMonthly: base.managementFeeMonthly ?? incoming.managementFeeMonthly,
    dedupeStatus: mergedSources.length > 1 ? 'merged_multi_source' : base.dedupeStatus,
    sourcesSummary: mergedSources,
    lastFetchedAt: latestFetchedAt,
    publishedAt: base.publishedAt ?? incoming.publishedAt ?? null,
    decorationDescriptionRaw:
      base.decorationDescriptionRaw ?? incoming.decorationDescriptionRaw ?? null,
    conditionDescriptionRaw:
      base.conditionDescriptionRaw ?? incoming.conditionDescriptionRaw ?? null,
    transportationRaw: base.transportationRaw ?? incoming.transportationRaw ?? null,
    photos: mergedPhotos,
    dataCompletenessScore: Math.max(
      base.dataCompletenessScore ?? 0,
      incoming.dataCompletenessScore ?? 0,
    ),
  };
}

/**
 * Step 5：跨平台去重與合併
 * - 高度把握同一物件：合併並保留所有 sourcesSummary（含各平台不同開價與連結）
 * - 無法確定是否同一物件：標記 dedupeStatus = 'suspected_duplicate'，絕不武斷合併
 */
export function deduplicateProperties(records: PropertyRecord[]): PropertyRecord[] {
  const result: PropertyRecord[] = [];

  for (const record of records) {
    let mergedIndex = -1;
    const suspectedMatches: Array<{ index: number; reasons: string[] }> = [];

    for (let i = 0; i < result.length; i += 1) {
      const comparison = comparePropertiesForDedupe(result[i], record);
      if (comparison.relation === 'exact_url' || comparison.relation === 'confident_same') {
        mergedIndex = i;
        break;
      }
      if (comparison.relation === 'suspected_duplicate') {
        suspectedMatches.push({ index: i, reasons: comparison.reasons });
      }
    }

    if (mergedIndex !== -1) {
      result[mergedIndex] = mergeTwoProperties(result[mergedIndex], record);
      continue;
    }

    const cloned: PropertyRecord = {
      ...record,
      sourcesSummary: [...record.sourcesSummary],
    };

    if (suspectedMatches.length > 0) {
      const firstMatch = suspectedMatches[0];
      const peer = result[firstMatch.index];
      const reasonSummary = firstMatch.reasons.slice(0, 3).join('、');
      const noteForIncoming = `與「${peer.canonicalTitle}」（${peer.sourcesSummary[0]?.platformLabel ?? '他平台'}）疑似為同一物件（${reasonSummary}），因證據未達高把握故未自動合併，請人工比對。`;
      const noteForPeer = `與「${cloned.canonicalTitle}」（${cloned.sourcesSummary[0]?.platformLabel ?? '他平台'}）疑似為同一物件（${reasonSummary}），因證據未達高把握故未自動合併，請人工比對。`;

      cloned.dedupeStatus = 'suspected_duplicate';
      cloned.suspectedDuplicateNote = noteForIncoming;

      if (peer.dedupeStatus !== 'merged_multi_source') {
        peer.dedupeStatus = 'suspected_duplicate';
      }
      if (!peer.suspectedDuplicateNote) {
        peer.suspectedDuplicateNote = noteForPeer;
      }
    }

    result.push(cloned);
  }

  return result;
}
