import type { SearchCriteria } from '../types/criteria';

export interface CriteriaValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  errorList: string[];
}

export const MAX_FREE_TEXT_LENGTH = 2000;

export function validateSearchCriteria(
  criteria: SearchCriteria,
): CriteriaValidationResult {
  const errors: Record<string, string> = {};

  // A. 預算驗證
  const { budget } = criteria;
  if (!Number.isFinite(budget.totalBudgetMaxWan) || budget.totalBudgetMaxWan <= 0) {
    errors['budget.totalBudgetMaxWan'] = '總購屋預算上限必須大於 0 萬元。';
  } else if (budget.totalBudgetMaxWan > 100000) {
    errors['budget.totalBudgetMaxWan'] = '總購屋預算上限超過合理範圍，請確認單位為「萬元」。';
  }

  if (budget.purchasePriceMode === 'manual') {
    if (!Number.isFinite(budget.purchasePriceMaxWan) || budget.purchasePriceMaxWan <= 0) {
      errors['budget.purchasePriceMaxWan'] = '手動成交價上限必須大於 0 萬元。';
    } else if (
      Number.isFinite(budget.totalBudgetMaxWan) &&
      budget.totalBudgetMaxWan > 0 &&
      budget.purchasePriceMaxWan > budget.totalBudgetMaxWan
    ) {
      errors['budget.purchasePriceMaxWan'] =
        '房屋成交價上限不得大於總購屋預算上限（別忘了預留稅費、修繕與預備金）。';
    }
  }

  if (budget.useLoan) {
    if (
      !Number.isFinite(budget.loanRatioPercent) ||
      budget.loanRatioPercent < 10 ||
      budget.loanRatioPercent > 90
    ) {
      errors['budget.loanRatioPercent'] = '預計貸款成數請填寫 10% 至 90% 之間。';
    }
    if (
      !Number.isFinite(budget.loanYears) ||
      budget.loanYears < 5 ||
      budget.loanYears > 40
    ) {
      errors['budget.loanYears'] = '貸款年限請填寫 5 至 40 年之間。';
    }
    if (
      !Number.isFinite(budget.loanInterestRatePercent) ||
      budget.loanInterestRatePercent < 0.5 ||
      budget.loanInterestRatePercent > 10
    ) {
      errors['budget.loanInterestRatePercent'] = '貸款年利率請填寫 0.5% 至 10% 之間。';
    }
    if (budget.downPaymentWan < 0) {
      errors['budget.downPaymentWan'] = '預計自備款不可小於 0 萬元。';
    }
  }

  // B. 區域與通勤驗證
  const { location } = criteria;
  if (location.cities.length === 0 && location.landmarks.length === 0) {
    errors['location.cities'] = '請至少選擇 1 個縣市，或輸入至少 1 個指定地標／車站。';
  }

  if (
    !Number.isFinite(location.commute.maxOneWayMinutes) ||
    location.commute.maxOneWayMinutes < 5 ||
    location.commute.maxOneWayMinutes > 180
  ) {
    errors['location.commute.maxOneWayMinutes'] =
      '可接受單程通勤時間請介於 5 至 180 分鐘之間。';
  }

  if (location.commute.willingToExtendForBetterValue) {
    if (
      !Number.isFinite(location.commute.extraMinutesAcceptable) ||
      location.commute.extraMinutesAcceptable < 5 ||
      location.commute.extraMinutesAcceptable > 60
    ) {
      errors['location.commute.extraMinutesAcceptable'] =
        '願意增加的通勤分鐘數請介於 5 至 60 分鐘之間。';
    }
  }

  // C. 房屋條件驗證
  const { propertySpec } = criteria;
  if (propertySpec.minTotalPing !== null && propertySpec.minTotalPing <= 0) {
    errors['propertySpec.minTotalPing'] = '最低坪數必須大於 0 坪。';
  }
  if (propertySpec.maxTotalPing !== null && propertySpec.maxTotalPing <= 0) {
    errors['propertySpec.maxTotalPing'] = '最高坪數必須大於 0 坪。';
  }
  if (
    propertySpec.minTotalPing !== null &&
    propertySpec.maxTotalPing !== null &&
    propertySpec.minTotalPing > propertySpec.maxTotalPing
  ) {
    errors['propertySpec.maxTotalPing'] = '最高坪數不得小於最低坪數。';
  }

  if (
    propertySpec.maxBuildingAge !== null &&
    (propertySpec.maxBuildingAge < 0 || propertySpec.maxBuildingAge > 80)
  ) {
    errors['propertySpec.maxBuildingAge'] = '屋齡上限請介於 0 至 80 年之間。';
  }

  // E. 自然語言字數上限
  if (criteria.freeTextInput.length > MAX_FREE_TEXT_LENGTH) {
    errors['freeTextInput'] = `自由輸入條件請勿超過 ${MAX_FREE_TEXT_LENGTH} 字。`;
  }

  const errorList = Object.values(errors);
  return {
    valid: errorList.length === 0,
    errors,
    errorList,
  };
}
