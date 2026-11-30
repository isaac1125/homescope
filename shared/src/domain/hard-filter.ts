import type { HardFilterCheckItem, HardFilterResult } from '../types/analysis';
import type { SearchCriteria } from '../types/criteria';
import type { PropertyRecord } from '../types/property';

/**
 * 硬性條件過濾器（嚴格遵守規則 10、11、14、17、18）
 * - 硬性條件不可被評分抵銷
 * - 缺值欄位（null）絕不臆測為頂樓或無電梯，而是回傳 uncertain 供介面標記「未提供（待確認）」
 */
export function evaluateHardFilters(
  property: PropertyRecord,
  criteria: SearchCriteria,
  primaryTotalCostWan: number | null,
): HardFilterResult {
  const checks: HardFilterCheckItem[] = [];

  // 1. 總預算硬性上限（規則 10、17）
  const budgetMax = criteria.budget.totalBudgetMaxWan;
  if (primaryTotalCostWan === null || !Number.isFinite(primaryTotalCostWan)) {
    checks.push({
      rule: 'total_budget',
      label: '總預算上限',
      status: 'uncertain',
      reason: '來源未提供開價，無法試算總成本與確認是否超預算（請檢視原始來源頁確認）。',
    });
  } else if (primaryTotalCostWan > budgetMax) {
    const overWan = Math.round((primaryTotalCostWan - budgetMax) * 10) / 10;
    checks.push({
      rule: 'total_budget',
      label: '總預算上限',
      status: 'fail',
      reason: `保守情境預估總成本 ${primaryTotalCostWan} 萬元，已超出總預算上限 ${budgetMax} 萬元（超支 ${overWan} 萬元）。`,
    });
  } else {
    checks.push({
      rule: 'total_budget',
      label: '總預算上限',
      status: 'pass',
      reason: `保守情境預估總成本 ${primaryTotalCostWan} 萬元，未超出總預算上限 ${budgetMax} 萬元。`,
    });
  }

  // 2. 頂樓完全排除（規則 11、14：樓層缺值不可推測頂樓）
  if (criteria.propertySpec.floor.topFloorPolicy === 'exclude') {
    if (property.floor.isTopFloor === true) {
      checks.push({
        rule: 'top_floor',
        label: '完全排除頂樓',
        status: 'fail',
        reason: `物件位於頂樓（${property.floor.rawText ?? '頂樓'}），違反「完全排除頂樓」硬性條件。`,
      });
    } else if (property.floor.isTopFloor === null) {
      checks.push({
        rule: 'top_floor',
        label: '完全排除頂樓',
        status: 'uncertain',
        reason: '樓層資訊未提供，無法確認是否為頂樓（待向房仲確認，系統不自行推測）。',
      });
    } else {
      checks.push({
        rule: 'top_floor',
        label: '完全排除頂樓',
        status: 'pass',
        reason: `非頂樓（${property.floor.rawText ?? '已確認'}）。`,
      });
    }
  }

  // 3. 一樓排除
  if (criteria.propertySpec.floor.groundFloorPolicy === 'exclude') {
    if (property.floor.isGroundFloor === true) {
      checks.push({
        rule: 'ground_floor',
        label: '排除一樓',
        status: 'fail',
        reason: `物件位於一樓（${property.floor.rawText ?? '1F'}），違反排除一樓條件。`,
      });
    } else if (property.floor.isGroundFloor === null) {
      checks.push({
        rule: 'ground_floor',
        label: '排除一樓',
        status: 'uncertain',
        reason: '樓層資訊未提供，待確認是否為一樓。',
      });
    } else {
      checks.push({
        rule: 'ground_floor',
        label: '排除一樓',
        status: 'pass',
        reason: '非一樓。',
      });
    }
  }

  // 4. 排除區域（硬性排除）
  const excludedAreas = criteria.location.excludedAreas
    .map((area) => area.trim())
    .filter(Boolean);
  if (excludedAreas.length > 0) {
    const locationHaystack = [
      property.city ?? '',
      property.district ?? '',
      property.addressText ?? '',
      property.canonicalTitle,
    ].join(' ');
    const matchedExcluded = excludedAreas.find((area) =>
      locationHaystack.includes(area),
    );
    if (matchedExcluded) {
      checks.push({
        rule: 'excluded_area',
        label: '排除區域',
        status: 'fail',
        reason: `物件位址命中排除區域「${matchedExcluded}」。`,
      });
    } else {
      checks.push({
        rule: 'excluded_area',
        label: '排除區域',
        status: 'pass',
        reason: '未落入排除區域。',
      });
    }
  }

  // 5. 電梯必要條件
  if (criteria.propertySpec.floor.elevatorPolicy === 'required') {
    if (property.hasElevator === false) {
      checks.push({
        rule: 'elevator',
        label: '必要電梯',
        status: 'fail',
        reason: '物件無電梯，不符合「必要電梯」硬性條件。',
      });
    } else if (property.hasElevator === null) {
      checks.push({
        rule: 'elevator',
        label: '必要電梯',
        status: 'uncertain',
        reason: '電梯資訊未提供，待確認是否有電梯。',
      });
    } else {
      checks.push({
        rule: 'elevator',
        label: '必要電梯',
        status: 'pass',
        reason: '已確認具備電梯。',
      });
    }
  }

  // 6. 不接受無電梯四、五樓以上
  if (
    !criteria.propertySpec.floor.acceptFourthFifthWalkup &&
    property.hasElevator === false &&
    typeof property.floor.current === 'number' &&
    property.floor.current >= 4
  ) {
    checks.push({
      rule: 'walkup_fourth_fifth',
      label: '不接受無電梯四、五樓',
      status: 'fail',
      reason: `無電梯且位於 ${property.floor.current} 樓，不符合樓層負擔條件。`,
    });
  }

  const failedChecks = checks.filter((item) => item.status === 'fail');
  const uncertainChecks = checks.filter((item) => item.status === 'uncertain');

  return {
    passed: failedChecks.length === 0,
    failedReasons: failedChecks.map((item) => item.reason),
    uncertainChecks,
    checks,
  };
}
