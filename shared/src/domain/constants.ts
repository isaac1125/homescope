import type { ConditionGrade, SearchCriteria } from '../types/criteria';
import type { CostAssumptionConfig, OverridableCostItemKey } from '../types/cost';
import type { EvidenceType, ListingStatus } from '../types/property';

/** 實價登錄至少需達 3 筆樣本，才能估算合理議價情境（核心規則 7） */
export const MIN_COMPARABLE_SAMPLE_COUNT = 3;

/** 預算警示燈號門檻（比例） */
export const BUDGET_ALERT_THRESHOLDS = {
  greenMaxExclusive: 0.85,
  yellowMaxInclusive: 0.95,
  redMaxInclusive: 1.0,
} as const;

export const DEFAULT_COST_ASSUMPTION_CONFIG: CostAssumptionConfig = {
  agentFeeRate: 0.02,
  deedTaxEstimateRate: 0.005,
  notaryFeeWan: 2,
  registrationFeeWan: 1,
  loanRelatedFeesWan: 1.5,
  referencePing: 32,
  conservativePriceRatio: 0.98,
  aggressivePriceRatio: 0.88,
};

export interface ConditionGradePreset {
  grade: ConditionGrade;
  title: string;
  shortLabel: string;
  description: string;
  /** 依參考坪數每坪推算之各分項預設係數（萬元/坪）或定額（萬元） */
  renovationPerPingWan: {
    painting: number;
    flooring: number;
    plumbingElectrical: number;
    otherRenovation: number;
  };
  renovationFixedWan: {
    kitchen: number;
    bathroom: number;
    waterproofing: number;
    piping: number;
  };
  defaultFurnitureWan: number;
  defaultAppliancesWan: number;
  defaultMovingWan: number;
  defaultEmergencyReserveWan: number;
  assumptionSummary: string;
}

export const CONDITION_GRADE_PRESETS: Record<ConditionGrade, ConditionGradePreset> = {
  A: {
    grade: 'A',
    title: 'A. 可直接入住（拎包入住型）',
    shortLabel: 'A 拎包入住',
    description: '屋況良好、幾乎不需整修，預留基本清潔、局部補漆與軟裝預算即可。',
    renovationPerPingWan: {
      painting: 0.2,
      flooring: 0,
      plumbingElectrical: 0.1,
      otherRenovation: 0.1,
    },
    renovationFixedWan: {
      kitchen: 0,
      bathroom: 0,
      waterproofing: 0,
      piping: 0,
    },
    defaultFurnitureWan: 15,
    defaultAppliancesWan: 10,
    defaultMovingWan: 3,
    defaultEmergencyReserveWan: 30,
    assumptionSummary: 'A 級假設基礎設施正常，僅估局部補漆、細清與少量檢修。',
  },
  B: {
    grade: 'B',
    title: 'B. 實用整理型（不需豪華裝潢）',
    shortLabel: 'B 實用整理',
    description: '屋況正常但需油漆、部分地板或局部水電防水整理，強調實用好住。',
    renovationPerPingWan: {
      painting: 0.4,
      flooring: 0.45,
      plumbingElectrical: 0.5,
      otherRenovation: 0.25,
    },
    renovationFixedWan: {
      kitchen: 8,
      bathroom: 12,
      waterproofing: 8,
      piping: 8,
    },
    defaultFurnitureWan: 20,
    defaultAppliancesWan: 15,
    defaultMovingWan: 3,
    defaultEmergencyReserveWan: 40,
    assumptionSummary: 'B 級假設保留既有格局，估全室油漆、局部地板、基礎管線與局部廚衛防水整理。',
  },
  C: {
    grade: 'C',
    title: 'C. 基礎工程完成即可',
    shortLabel: 'C 基礎工程',
    description: '水電、防水、管線與基本廚衛需較完整更新，外觀採簡約實用風格。',
    renovationPerPingWan: {
      painting: 0.55,
      flooring: 0.75,
      plumbingElectrical: 0.95,
      otherRenovation: 0.45,
    },
    renovationFixedWan: {
      kitchen: 22,
      bathroom: 28,
      waterproofing: 18,
      piping: 20,
    },
    defaultFurnitureWan: 25,
    defaultAppliancesWan: 18,
    defaultMovingWan: 3,
    defaultEmergencyReserveWan: 50,
    assumptionSummary: 'C 級假設進行中度基礎翻修（水電重拉、防水與基本廚衛更新）。',
  },
  D: {
    grade: 'D',
    title: 'D. 可接受原始屋況（完整翻修）',
    shortLabel: 'D 原始翻修',
    description: '可接受老屋或原始屋況，預算須完整計入拆除、管線重配、防水、廚衛與全室裝修。',
    renovationPerPingWan: {
      painting: 0.75,
      flooring: 1.15,
      plumbingElectrical: 1.4,
      otherRenovation: 0.9,
    },
    renovationFixedWan: {
      kitchen: 35,
      bathroom: 45,
      waterproofing: 28,
      piping: 32,
    },
    defaultFurnitureWan: 30,
    defaultAppliancesWan: 22,
    defaultMovingWan: 4,
    defaultEmergencyReserveWan: 60,
    assumptionSummary: 'D 級假設全室基礎拆除重作，含全套水電管線、防水工程與廚衛換新。',
  },
};

export const COST_ITEM_LABELS: Record<OverridableCostItemKey, string> = {
  agentFee: '仲介服務費',
  deedAndOtherTaxes: '契稅及其他稅費',
  notaryFee: '代書費',
  registrationFee: '登記規費',
  loanRelatedFees: '貸款開辦與設定規費',
  loanInterest: '貸款利息（參考揭露）',
  painting: '油漆工程',
  flooring: '地板工程',
  plumbingElectrical: '水電工程',
  kitchen: '廚房修繕',
  bathroom: '浴室修繕',
  waterproofing: '防水工程',
  piping: '管線更新',
  otherRenovation: '其他修繕／保護清潔',
  furniture: '家具購置',
  appliances: '家電購置',
  moving: '搬遷費用',
  emergencyReserve: '緊急預備金',
};

export const EVIDENCE_TYPE_META: Record<
  EvidenceType,
  { label: string; description: string }
> = {
  agent_claim: {
    label: '房仲宣稱',
    description: '來自刊登廣告文案或房仲敘述，非驗屋結論，需現場查證。',
  },
  photo_observable: {
    label: '照片可觀察',
    description: '由公開照片可見之表層狀態，無法代表隱蔽工程或管線現況。',
  },
  documented: {
    label: '文件紀錄',
    description: '來自實價登錄、登記資料或明確書面資訊。',
  },
  unverified: {
    label: '待確認',
    description: '公開資料未提供或不足以確認，看屋時須向房仲／屋主查證。',
  },
};

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  active_confirmed: '已確認刊登中',
  search_visible_unverified: '搜尋結果可見，尚未確認是否在售',
  listed_in_search_unverified: '搜尋結果可見，尚未確認是否在售',
  link_broken: '連結失效',
  page_invalid: '頁面失效',
  delisted: '已下架',
  unknown: '狀態未知',
};

export function createDefaultSearchCriteria(): SearchCriteria {
  return {
    profileName: '我的自住購屋條件',
    budget: {
      totalBudgetMaxWan: 1800,
      purchasePriceMaxWan: 1560,
      purchasePriceMode: 'auto',
      includeRenovation: true,
      includeFurnitureAppliances: true,
      includeEmergencyReserve: true,
      includeLoanInterest: false,
      useLoan: true,
      downPaymentWan: 400,
      loanRatioPercent: 80,
      loanYears: 30,
      loanInterestRatePercent: 2.2,
    },
    location: {
      cities: ['新北市'],
      districts: ['板橋區', '中和區', '永和區'],
      townships: [],
      landmarks: ['捷運江子翠站', '捷運新埔站'],
      excludedAreas: [],
      acceptAdjacentDistricts: true,
      commute: {
        destination: '台北車站',
        modes: ['mrt', 'bus'],
        maxOneWayMinutes: 40,
        willingToExtendForBetterValue: true,
        extraMinutesAcceptable: 15,
      },
    },
    propertySpec: {
      layouts: ['3room'],
      acceptThreePlusOne: true,
      buildingTypes: ['elevator_building', 'mansion'],
      minTotalPing: 26,
      maxTotalPing: 45,
      maxBuildingAge: 28,
      parkingRequired: 'preferred',
      balconyRequired: 'required',
      cornerUnitRequired: 'optional',
      dualAspectLightingRequired: 'preferred',
      floor: {
        elevatorPolicy: 'required',
        preferredBands: ['mid', 'high'],
        topFloorPolicy: 'exclude',
        groundFloorPolicy: 'exclude',
        acceptWalkupApartment: false,
        acceptFourthFifthWalkup: false,
      },
    },
    conditionSpec: {
      acceptableGrades: ['A', 'B'],
      primaryGrade: 'B',
      customRequirements: '不要漏水、不要壁癌、希望管線正常可直接整理入住',
    },
    freeTextInput: '',
    hardConstraintKeys: [
      'budget.totalBudgetMaxWan',
      'propertySpec.floor.topFloorPolicy',
      'propertySpec.floor.elevatorPolicy',
    ],
    parsedFromTextLog: [],
  };
}
