import type { BuildingType, ConditionGrade } from './criteria';

export type EvidenceType =
  | 'agent_claim'
  | 'photo_observable'
  | 'documented'
  | 'unverified';

export type ListingStatus =
  | 'active_confirmed'
  | 'search_visible_unverified'
  | 'listed_in_search_unverified'
  | 'link_broken'
  | 'page_invalid'
  | 'delisted'
  | 'unknown';

export type DedupeStatus =
  | 'unique'
  | 'merged_multi_source'
  | 'suspected_duplicate';

export type LocationPrecision =
  | 'exact_address'
  | 'street_or_landmark'
  | 'district_only'
  | 'unknown';

export type RiskSeverity = 'low' | 'medium' | 'high';

export type RiskStatus =
  | 'confirmed_issue'
  | 'suspected_from_photo'
  | 'to_be_verified';

export interface PropertySourceSummary {
  sourceId: string;
  platform: '591' | 'yungching' | 'sinyi' | 'rakuya' | 'housefun' | 'other';
  platformLabel: string;
  askingPriceWan: number | null;
  originalTitle: string;
  originalUrl: string;
  fetchedAt: string;
  publishedAt?: string | null;
  sourceListingStatus: ListingStatus;
  httpStatusCode?: number | null;
  statusReason?: string | null;
}

export interface ComparableSalesSummary {
  sampleCount: number;
  /** 周邊實價登錄中位數單價（萬元/坪），樣本不足或查無資料時為 null */
  medianUnitPriceWan: number | null;
  periodLabel: string;
  dataSource: string;
}

export interface PropertyRiskItem {
  category: string;
  title: string;
  severity: RiskSeverity;
  status: RiskStatus;
  evidenceType: EvidenceType;
  detail: string;
}

export interface DecorationEvidenceItem {
  text: string;
  evidenceType: EvidenceType;
  sourceLabel?: string;
}

export interface DecorationAssessmentSummary {
  /** 1=幾乎可直接入住, 2=局部整理, 3=中度整修, 4=大型翻修, 5=資訊不足待現場確認 */
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  estimatedConditionGrade: ConditionGrade;
  note: string;
  evidences: DecorationEvidenceItem[];
}

export interface PropertyLayoutInfo {
  rooms: number | null;
  livingRooms: number | null;
  bathrooms: number | null;
  isThreePlusOne: boolean;
  rawText: string | null;
}

export interface PropertyAreaInfo {
  totalPing: number | null;
  mainBuildingPing: number | null;
  attachedPing: number | null;
  parkingPing: number | null;
}

export interface PropertyFloorInfo {
  current: number | null;
  total: number | null;
  /** 樓層資訊不足時必須為 null，不可推測是否為頂樓 */
  isTopFloor: boolean | null;
  isGroundFloor: boolean | null;
  rawText: string | null;
}

export interface PropertyParkingInfo {
  hasParking: boolean | null;
  type: string | null;
  rawText: string | null;
}

export interface PropertyCommuteSummary {
  nearestStation: string | null;
  estimatedMinutes: number | null;
  isEstimated: boolean;
  note: string;
}

export interface PropertyRecord {
  propertyId: string;
  canonicalTitle: string;
  /** 標示是否為 Phase 1 測試用假資料，提醒使用者非真實刊登 */
  isMockFixture: boolean;
  fixtureScenarioTag: string;
  city: string | null;
  district: string | null;
  addressText: string | null;
  locationPrecision: LocationPrecision;
  askingPriceWan: {
    min: number | null;
    max: number | null;
    primary: number | null;
    hasDiscrepancy: boolean;
  };
  layout: PropertyLayoutInfo;
  area: PropertyAreaInfo;
  buildingAgeYears: number | null;
  floor: PropertyFloorInfo;
  buildingType: BuildingType | null;
  hasElevator: boolean | null;
  parking: PropertyParkingInfo;
  balcony: boolean | null;
  managementFeeMonthly: number | null;
  listingStatus: ListingStatus;
  dedupeStatus: DedupeStatus;
  suspectedDuplicateNote: string | null;
  sourcesSummary: PropertySourceSummary[];
  comparableSales: ComparableSalesSummary;
  decorationAssessment: DecorationAssessmentSummary;
  risks: PropertyRiskItem[];
  commuteSummary: PropertyCommuteSummary;
  pros: DecorationEvidenceItem[];
  questionsToVerify: string[];
  lastFetchedAt: string;
  publishedAt?: string | null;
  decorationDescriptionRaw?: string | null;
  conditionDescriptionRaw?: string | null;
  transportationRaw?: string | null;
  photos?: string[];
  missingFields?: string[];
  dataCompletenessScore?: number;
}
