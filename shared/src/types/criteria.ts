export type PurchasePriceMode = 'auto' | 'manual';

export type CommuteMode =
  | 'mrt'
  | 'train'
  | 'bus'
  | 'drive'
  | 'scooter'
  | 'walk_bike';

export type LayoutOption = 'studio' | '1room' | '2room' | '3room' | '4plus';

export type BuildingType =
  | 'apartment'
  | 'mansion'
  | 'elevator_building'
  | 'townhouse';

export type RequirementLevel = 'required' | 'preferred' | 'optional';

export type FloorBand = 'low' | 'mid' | 'high';

export type TopFloorPolicy = 'acceptable' | 'avoid' | 'exclude';

export type GroundFloorPolicy = 'acceptable' | 'exclude';

export type ConditionGrade = 'A' | 'B' | 'C' | 'D';

export interface BudgetCriteria {
  /** 總購屋預算上限（萬元，包含所有成本項） */
  totalBudgetMaxWan: number;
  /** 房屋成交價上限（萬元，auto 時由引擎反推） */
  purchasePriceMaxWan: number;
  purchasePriceMode: PurchasePriceMode;
  includeRenovation: boolean;
  includeFurnitureAppliances: boolean;
  includeEmergencyReserve: boolean;
  includeLoanInterest: boolean;
  useLoan: boolean;
  downPaymentWan: number;
  loanRatioPercent: number;
  loanYears: number;
  loanInterestRatePercent: number;
}

export interface CommuteCriteria {
  destination: string;
  modes: CommuteMode[];
  maxOneWayMinutes: number;
  willingToExtendForBetterValue: boolean;
  extraMinutesAcceptable: number;
}

export interface LocationCriteria {
  cities: string[];
  districts: string[];
  townships: string[];
  landmarks: string[];
  excludedAreas: string[];
  acceptAdjacentDistricts: boolean;
  commute: CommuteCriteria;
}

export interface FloorCriteria {
  elevatorPolicy: RequirementLevel;
  preferredBands: FloorBand[];
  topFloorPolicy: TopFloorPolicy;
  groundFloorPolicy: GroundFloorPolicy;
  acceptWalkupApartment: boolean;
  acceptFourthFifthWalkup: boolean;
}

export interface PropertySpecCriteria {
  layouts: LayoutOption[];
  acceptThreePlusOne: boolean;
  buildingTypes: BuildingType[];
  minTotalPing: number | null;
  maxTotalPing: number | null;
  maxBuildingAge: number | null;
  parkingRequired: RequirementLevel;
  balconyRequired: RequirementLevel;
  cornerUnitRequired: RequirementLevel;
  dualAspectLightingRequired: RequirementLevel;
  floor: FloorCriteria;
}

export interface ConditionSpecCriteria {
  acceptableGrades: ConditionGrade[];
  primaryGrade: ConditionGrade;
  customRequirements: string;
}

export interface ParsedCriteriaLogItem {
  id: string;
  snippet: string;
  field: string;
  label: string;
  summary: string;
  constraintType: 'hard' | 'preference';
  appliedAt: string;
}

export interface SearchCriteria {
  profileName: string;
  budget: BudgetCriteria;
  location: LocationCriteria;
  propertySpec: PropertySpecCriteria;
  conditionSpec: ConditionSpecCriteria;
  freeTextInput: string;
  hardConstraintKeys: string[];
  parsedFromTextLog: ParsedCriteriaLogItem[];
}
