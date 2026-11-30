import { BUDGET_ALERT_THRESHOLDS } from './constants';
import type { BudgetAlertLevel } from '../types/cost';

export interface BudgetAlertMeta {
  level: BudgetAlertLevel;
  label: string;
  shortLabel: string;
  description: string;
  usagePercent: number;
}

export function evaluateBudgetAlert(
  totalCostWan: number,
  totalBudgetMaxWan: number,
): BudgetAlertMeta {
  if (totalBudgetMaxWan <= 0) {
    return {
      level: 'over_budget',
      label: '超出預算',
      shortLabel: '超預算',
      description: '總購屋預算上限尚未有效設定，請先填入大於 0 的總預算。',
      usagePercent: 100,
    };
  }

  const ratio = totalCostWan / totalBudgetMaxWan;
  const usagePercent = Math.round(ratio * 1000) / 10;

  if (ratio < BUDGET_ALERT_THRESHOLDS.greenMaxExclusive) {
    return {
      level: 'green',
      label: '綠燈・預算充裕',
      shortLabel: '綠燈 <85%',
      description: '預估總成本低於總預算 85%，現金流與突發修繕緩衝空間充足。',
      usagePercent,
    };
  }

  if (ratio <= BUDGET_ALERT_THRESHOLDS.yellowMaxInclusive) {
    return {
      level: 'yellow',
      label: '黃燈・預算適中',
      shortLabel: '黃燈 85%–95%',
      description: '預估總成本落在預算 85%–95%，屬可控範圍，建議留意裝修追加與緊急預備金。',
      usagePercent,
    };
  }

  if (ratio <= BUDGET_ALERT_THRESHOLDS.redMaxInclusive) {
    return {
      level: 'red',
      label: '紅燈・貼近上限',
      shortLabel: '紅燈 >95%–100%',
      description: '預估總成本已達預算 95%–100%，風險偏高，任何修繕追加都可能超支。',
      usagePercent,
    };
  }

  return {
    level: 'over_budget',
    label: '超出預算・不可推薦',
    shortLabel: '超預算 >100%',
    description: '預估總成本超過您設定的總預算上限，依法則不可列為符合預算推薦物件。',
    usagePercent,
  };
}
