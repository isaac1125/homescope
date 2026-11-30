import type { BudgetAlertLevel, ThreeScenariosResult } from './cost';
import type { PropertyRecord } from './property';

export type HardFilterStatus = 'pass' | 'fail' | 'uncertain';

export interface HardFilterCheckItem {
  rule:
    | 'total_budget'
    | 'top_floor'
    | 'ground_floor'
    | 'excluded_area'
    | 'elevator'
    | 'walkup_fourth_fifth';
  label: string;
  status: HardFilterStatus;
  reason: string;
}

export interface HardFilterResult {
  passed: boolean;
  failedReasons: string[];
  uncertainChecks: HardFilterCheckItem[];
  checks: HardFilterCheckItem[];
}

export interface PropertyEvaluationResult {
  property: PropertyRecord;
  scenarios: ThreeScenariosResult;
  hardFilter: HardFilterResult;
  primaryAlertLevel: BudgetAlertLevel | null;
  primaryTotalCostWan: number | null;
  primaryBudgetUsageRatio: number | null;
}
