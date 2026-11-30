import type {
  BuildingType,
  CommuteMode,
  ConditionGrade,
  LayoutOption,
  RequirementLevel,
  TopFloorPolicy,
} from '@homescope/shared';

export interface ParsedFieldProposal {
  id: string;
  field: string;
  label: string;
  snippet: string;
  summary: string;
  constraintType: 'hard' | 'preference';
  confidence: 'high' | 'medium';
  applyValue: unknown;
}

export interface ParsedCriteriaPatch {
  totalBudgetMaxWan?: number;
  includeRenovation?: boolean;
  cities?: string[];
  districts?: string[];
  landmarks?: string[];
  excludedAreas?: string[];
  commuteDestination?: string;
  commuteModes?: CommuteMode[];
  maxOneWayMinutes?: number;
  layouts?: LayoutOption[];
  acceptThreePlusOne?: boolean;
  buildingTypes?: BuildingType[];
  minTotalPing?: number;
  maxTotalPing?: number;
  maxBuildingAge?: number;
  elevatorPolicy?: RequirementLevel;
  topFloorPolicy?: TopFloorPolicy;
  groundFloorPolicy?: 'acceptable' | 'exclude';
  acceptFourthFifthWalkup?: boolean;
  primaryGrade?: ConditionGrade;
  customConditionNotes?: string[];
}

export interface ParsedCriteriaProposal {
  rawText: string;
  parserMode: 'mock_rule_based' | 'llm_backend';
  matches: ParsedFieldProposal[];
  patch: ParsedCriteriaPatch;
  unrecognizedNotes: string[];
}

/**
 * 可抽換的自然語言解析介面
 * Phase 1 注入本地規則式 MockNaturalLanguageParser；Phase 2/3 可無痛替換為後端 Gemini API 實作。
 */
export interface NaturalLanguageParser {
  readonly mode: 'mock_rule_based' | 'llm_backend';
  parse(text: string): Promise<ParsedCriteriaProposal>;
}
