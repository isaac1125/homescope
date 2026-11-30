import type { ConditionGrade } from './criteria';

export type BudgetAlertLevel = 'green' | 'yellow' | 'red' | 'over_budget';

export type CostCategory = 'house' | 'renovation' | 'other';

export type CostItemKey =
  | 'purchasePrice'
  | 'agentFee'
  | 'deedAndOtherTaxes'
  | 'notaryFee'
  | 'registrationFee'
  | 'loanRelatedFees'
  | 'loanInterest'
  | 'painting'
  | 'flooring'
  | 'plumbingElectrical'
  | 'kitchen'
  | 'bathroom'
  | 'waterproofing'
  | 'piping'
  | 'otherRenovation'
  | 'furniture'
  | 'appliances'
  | 'moving'
  | 'emergencyReserve';

export type OverridableCostItemKey = Exclude<CostItemKey, 'purchasePrice'>;

export type CostOverrides = Partial<Record<OverridableCostItemKey, number | null>>;

export interface CostAssumptionConfig {
  /** 買方仲介服務費率（預設 0.02 = 2%） */
  agentFeeRate: number;
  /** 契稅及其他稅費估算率（相對於成交價的經驗估算率，預設 0.005 = 0.5%，附明確假設說明） */
  deedTaxEstimateRate: number;
  /** 代書費預設（萬元） */
  notaryFeeWan: number;
  /** 登記規費預設（萬元） */
  registrationFeeWan: number;
  /** 貸款開辦與設定規費預設（萬元） */
  loanRelatedFeesWan: number;
  /** 預估物件坪數（用於推算修繕預設值） */
  referencePing: number;
  /** 保守情境相對開價比例（預設 0.98） */
  conservativePriceRatio: number;
  /** 積極議價情境相對開價比例（預設 0.88） */
  aggressivePriceRatio: number;
}

export interface CostLineItem {
  key: CostItemKey;
  category: CostCategory;
  label: string;
  amountWan: number;
  defaultAmountWan: number;
  included: boolean;
  isOverridden: boolean;
  formulaDescription: string;
  assumptions: string[];
}

export interface CostCalculationInput {
  purchasePriceWan: number;
  totalBudgetMaxWan: number;
  conditionGrade: ConditionGrade;
  referencePing?: number;
  includeRenovation: boolean;
  includeFurnitureAppliances: boolean;
  includeEmergencyReserve: boolean;
  includeLoanInterest: boolean;
  useLoan: boolean;
  loanRatioPercent: number;
  loanYears: number;
  loanInterestRatePercent: number;
  overrides?: CostOverrides;
  config?: Partial<CostAssumptionConfig>;
}

export interface CostBreakdownResult {
  purchasePriceWan: number;
  items: CostLineItem[];
  houseSubtotalWan: number;
  renovationSubtotalWan: number;
  otherSubtotalWan: number;
  totalCostWan: number;
  loanPrincipalWan: number;
  monthlyMortgagePaymentWan: number;
  totalLoanInterestWan: number;
  totalBudgetMaxWan: number;
  budgetUsageRatio: number;
  remainingBudgetWan: number;
  alertLevel: BudgetAlertLevel;
  alertLabel: string;
  alertDescription: string;
  allAssumptions: string[];
}

export type ScenarioKey = 'conservative' | 'reasonable' | 'aggressive';

export interface CostScenarioResult {
  key: ScenarioKey;
  label: string;
  shortLabel: string;
  description: string;
  isCalculable: boolean;
  uncalculableReason: string | null;
  estimatedPurchasePriceWan: number | null;
  discountRatioFromAsking: number | null;
  assumptions: string[];
  breakdown: CostBreakdownResult | null;
  totalCostWan: number | null;
  budgetUsageRatio: number | null;
  alertLevel: BudgetAlertLevel | null;
}

export interface ThreeScenariosResult {
  conservative: CostScenarioResult;
  reasonable: CostScenarioResult;
  aggressive: CostScenarioResult;
  /** 主要用於預算燈號檢核與硬性過濾的情境（預設保守情境） */
  primaryScenarioKey: ScenarioKey;
  comparableSampleCount: number;
  isComparableSufficient: boolean;
}
