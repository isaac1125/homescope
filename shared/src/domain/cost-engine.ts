import {
  CONDITION_GRADE_PRESETS,
  COST_ITEM_LABELS,
  DEFAULT_COST_ASSUMPTION_CONFIG,
  MIN_COMPARABLE_SAMPLE_COUNT,
} from './constants';
import { evaluateBudgetAlert } from './budget-status';
import type { SearchCriteria } from '../types/criteria';
import type {
  CostAssumptionConfig,
  CostBreakdownResult,
  CostCalculationInput,
  CostLineItem,
  CostOverrides,
  CostScenarioResult,
  OverridableCostItemKey,
  ThreeScenariosResult,
} from '../types/cost';
import type { PropertyRecord } from '../types/property';

function roundWan(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * 本息平均攤還月付金與總利息（單位：萬元）
 */
export function calculateMortgageSummary(
  principalWan: number,
  annualRatePercent: number,
  years: number,
): { monthlyPaymentWan: number; totalInterestWan: number } {
  if (principalWan <= 0 || years <= 0) {
    return { monthlyPaymentWan: 0, totalInterestWan: 0 };
  }

  const totalMonths = Math.round(years * 12);
  const monthlyRate = annualRatePercent / 100 / 12;

  if (monthlyRate <= 0) {
    return {
      monthlyPaymentWan: roundWan(principalWan / totalMonths),
      totalInterestWan: 0,
    };
  }

  const factor = Math.pow(1 + monthlyRate, totalMonths);
  const monthlyPayment = (principalWan * monthlyRate * factor) / (factor - 1);
  const totalPayment = monthlyPayment * totalMonths;
  const totalInterest = Math.max(0, totalPayment - principalWan);

  return {
    monthlyPaymentWan: Math.round(monthlyPayment * 100) / 100,
    totalInterestWan: roundWan(totalInterest),
  };
}

function resolveOverride(
  overrides: CostOverrides | undefined,
  key: OverridableCostItemKey,
  defaultAmountWan: number,
): { amountWan: number; isOverridden: boolean } {
  const custom = overrides?.[key];
  if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0) {
    return { amountWan: roundWan(custom), isOverridden: true };
  }
  return { amountWan: roundWan(defaultAmountWan), isOverridden: false };
}

/**
 * 購屋總成本試算主引擎（零框架依賴純函數）
 * 所有項目皆回傳明確假設，且可由使用者覆寫單項數值。
 */
export function calculateTotalCost(
  input: CostCalculationInput,
): CostBreakdownResult {
  const config: CostAssumptionConfig = {
    ...DEFAULT_COST_ASSUMPTION_CONFIG,
    ...input.config,
  };
  const preset = CONDITION_GRADE_PRESETS[input.conditionGrade];
  const ping =
    typeof input.referencePing === 'number' && input.referencePing > 0
      ? input.referencePing
      : config.referencePing;

  const purchasePriceWan = Math.max(0, roundWan(input.purchasePriceWan));
  const loanRatio = Math.min(90, Math.max(0, input.loanRatioPercent)) / 100;
  const loanPrincipalWan = input.useLoan ? roundWan(purchasePriceWan * loanRatio) : 0;
  const mortgage = input.useLoan
    ? calculateMortgageSummary(
        loanPrincipalWan,
        input.loanInterestRatePercent,
        input.loanYears,
      )
    : { monthlyPaymentWan: 0, totalInterestWan: 0 };

  const items: CostLineItem[] = [];

  const pushItem = (params: {
    key: OverridableCostItemKey;
    category: 'house' | 'renovation' | 'other';
    defaultAmountWan: number;
    included: boolean;
    formulaDescription: string;
    assumptions: string[];
  }) => {
    const resolved = resolveOverride(
      input.overrides,
      params.key,
      params.defaultAmountWan,
    );
    const effectiveAmount = params.included ? resolved.amountWan : 0;
    const itemAssumptions = [...params.assumptions];
    if (resolved.isOverridden) {
      itemAssumptions.push(
        `使用者手動自訂為 ${resolved.amountWan} 萬元（系統預設 ${roundWan(params.defaultAmountWan)} 萬元）`,
      );
    }
    if (!params.included) {
      itemAssumptions.push('目前未勾選納入總成本計算');
    }

    items.push({
      key: params.key,
      category: params.category,
      label: COST_ITEM_LABELS[params.key],
      amountWan: effectiveAmount,
      defaultAmountWan: roundWan(params.defaultAmountWan),
      included: params.included,
      isOverridden: resolved.isOverridden,
      formulaDescription: params.formulaDescription,
      assumptions: itemAssumptions,
    });
  };

  // A. 房屋成本
  items.push({
    key: 'purchasePrice',
    category: 'house',
    label: '預估房屋成交價',
    amountWan: purchasePriceWan,
    defaultAmountWan: purchasePriceWan,
    included: true,
    isOverridden: false,
    formulaDescription: '依試算設定或議價情境之預估成交價（非單純開價）',
    assumptions: [`預估房屋成交價 ${purchasePriceWan} 萬元（請勿將開價直接視為成交價）`],
  });

  const agentRatePercent = Math.round(config.agentFeeRate * 1000) / 10;
  pushItem({
    key: 'agentFee',
    category: 'house',
    defaultAmountWan: purchasePriceWan * config.agentFeeRate,
    included: true,
    formulaDescription: `預估成交價 × ${agentRatePercent}%`,
    assumptions: [`買方仲介服務費預設以成交價 ${agentRatePercent}% 估算（實際依契約協商）`],
  });

  const deedRatePercent = Math.round(config.deedTaxEstimateRate * 1000) / 10;
  pushItem({
    key: 'deedAndOtherTaxes',
    category: 'house',
    defaultAmountWan: purchasePriceWan * config.deedTaxEstimateRate,
    included: true,
    formulaDescription: `預估成交價 × ${deedRatePercent}%（近似評定現值 6% 契稅與印花稅）`,
    assumptions: [
      `契稅與印花稅依台灣實務以成交價 ${deedRatePercent}% 經驗比例估算（實際依房屋評定現值課徵）`,
    ],
  });

  pushItem({
    key: 'notaryFee',
    category: 'house',
    defaultAmountWan: config.notaryFeeWan,
    included: true,
    formulaDescription: `固定估算 ${config.notaryFeeWan} 萬元`,
    assumptions: [`代書移轉與簽約代辦費預設 ${config.notaryFeeWan} 萬元`],
  });

  pushItem({
    key: 'registrationFee',
    category: 'house',
    defaultAmountWan: config.registrationFeeWan,
    included: true,
    formulaDescription: `固定估算 ${config.registrationFeeWan} 萬元`,
    assumptions: [`地政移轉登記規費與謄本費預設 ${config.registrationFeeWan} 萬元`],
  });

  pushItem({
    key: 'loanRelatedFees',
    category: 'house',
    defaultAmountWan: input.useLoan ? config.loanRelatedFeesWan : 0,
    included: input.useLoan,
    formulaDescription: input.useLoan
      ? `銀行開辦費、火險地震險與設定規費約 ${config.loanRelatedFeesWan} 萬元`
      : '未貸款故不計入',
    assumptions: [
      input.useLoan
        ? `使用貸款 ${input.loanRatioPercent}%（貸 ${loanPrincipalWan} 萬元），預估開辦費、抵押權設定規費與首年住宅險共 ${config.loanRelatedFeesWan} 萬元`
        : '使用者選擇全額現金購屋，無貸款設定費用',
    ],
  });

  pushItem({
    key: 'loanInterest',
    category: 'house',
    defaultAmountWan: input.useLoan ? mortgage.totalInterestWan : 0,
    included: input.useLoan && input.includeLoanInterest,
    formulaDescription: input.useLoan
      ? `貸款 ${loanPrincipalWan} 萬 / ${input.loanYears} 年 / 利率 ${input.loanInterestRatePercent}% 本息平均攤還總利息`
      : '未貸款故無利息',
    assumptions: [
      input.useLoan
        ? `房貸本息平均攤還預估月付約 ${mortgage.monthlyPaymentWan} 萬元，${input.loanYears} 年總利息約 ${mortgage.totalInterestWan} 萬元`
        : '未使用房貸',
    ],
  });

  // B. 修繕成本
  pushItem({
    key: 'painting',
    category: 'renovation',
    defaultAmountWan: preset.renovationPerPingWan.painting * ping,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel}：約 ${preset.renovationPerPingWan.painting} 萬/坪 × ${ping} 坪`,
    assumptions: [`油漆以 ${preset.shortLabel} 係數與參考坪數 ${ping} 坪估算`],
  });

  pushItem({
    key: 'flooring',
    category: 'renovation',
    defaultAmountWan: preset.renovationPerPingWan.flooring * ping,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel}：約 ${preset.renovationPerPingWan.flooring} 萬/坪 × ${ping} 坪`,
    assumptions: [`地板以 ${preset.shortLabel} 係數與參考坪數 ${ping} 坪估算`],
  });

  pushItem({
    key: 'plumbingElectrical',
    category: 'renovation',
    defaultAmountWan: preset.renovationPerPingWan.plumbingElectrical * ping,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel}：約 ${preset.renovationPerPingWan.plumbingElectrical} 萬/坪 × ${ping} 坪`,
    assumptions: [`水電工程以 ${preset.shortLabel} 係數與參考坪數 ${ping} 坪估算`],
  });

  pushItem({
    key: 'kitchen',
    category: 'renovation',
    defaultAmountWan: preset.renovationFixedWan.kitchen,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel} 廚房預設 ${preset.renovationFixedWan.kitchen} 萬元`,
    assumptions: [`廚房修繕依 ${preset.shortLabel} 級別預設 ${preset.renovationFixedWan.kitchen} 萬元`],
  });

  pushItem({
    key: 'bathroom',
    category: 'renovation',
    defaultAmountWan: preset.renovationFixedWan.bathroom,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel} 浴室預設 ${preset.renovationFixedWan.bathroom} 萬元`,
    assumptions: [`浴室修繕依 ${preset.shortLabel} 級別預設 ${preset.renovationFixedWan.bathroom} 萬元`],
  });

  pushItem({
    key: 'waterproofing',
    category: 'renovation',
    defaultAmountWan: preset.renovationFixedWan.waterproofing,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel} 防水預設 ${preset.renovationFixedWan.waterproofing} 萬元`,
    assumptions: [`防水工程依 ${preset.shortLabel} 級別預設 ${preset.renovationFixedWan.waterproofing} 萬元`],
  });

  pushItem({
    key: 'piping',
    category: 'renovation',
    defaultAmountWan: preset.renovationFixedWan.piping,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel} 管線更新預設 ${preset.renovationFixedWan.piping} 萬元`,
    assumptions: [`給排水管線更新依 ${preset.shortLabel} 級別預設 ${preset.renovationFixedWan.piping} 萬元`],
  });

  pushItem({
    key: 'otherRenovation',
    category: 'renovation',
    defaultAmountWan: preset.renovationPerPingWan.otherRenovation * ping,
    included: input.includeRenovation,
    formulaDescription: `${preset.shortLabel}：約 ${preset.renovationPerPingWan.otherRenovation} 萬/坪 × ${ping} 坪`,
    assumptions: [`包含細清、保護工程與雜項修繕（依 ${ping} 坪估算）`],
  });

  // C. 其他成本
  pushItem({
    key: 'furniture',
    category: 'other',
    defaultAmountWan: preset.defaultFurnitureWan,
    included: input.includeFurnitureAppliances,
    formulaDescription: `${preset.shortLabel} 家具預設 ${preset.defaultFurnitureWan} 萬元`,
    assumptions: [`基本自住家具（床組、沙發、餐桌椅、收納）預設 ${preset.defaultFurnitureWan} 萬元`],
  });

  pushItem({
    key: 'appliances',
    category: 'other',
    defaultAmountWan: preset.defaultAppliancesWan,
    included: input.includeFurnitureAppliances,
    formulaDescription: `${preset.shortLabel} 家電預設 ${preset.defaultAppliancesWan} 萬元`,
    assumptions: [`冷氣、冰箱、洗衣機、熱水器等基本家電預設 ${preset.defaultAppliancesWan} 萬元`],
  });

  pushItem({
    key: 'moving',
    category: 'other',
    defaultAmountWan: preset.defaultMovingWan,
    included: true,
    formulaDescription: `搬家與入厝雜費預設 ${preset.defaultMovingWan} 萬元`,
    assumptions: [`搬遷運輸與入厝基本雜支預設 ${preset.defaultMovingWan} 萬元`],
  });

  pushItem({
    key: 'emergencyReserve',
    category: 'other',
    defaultAmountWan: preset.defaultEmergencyReserveWan,
    included: input.includeEmergencyReserve,
    formulaDescription: `修繕追加與突發屋況緊急預備金預設 ${preset.defaultEmergencyReserveWan} 萬元`,
    assumptions: [
      `自住緊急預備金預設 ${preset.defaultEmergencyReserveWan} 萬元，避免交屋後發現隱蔽工程瑕疵造成資金吃緊`,
    ],
  });

  const houseSubtotalWan = roundWan(
    items
      .filter((item) => item.category === 'house')
      .reduce((sum, item) => sum + item.amountWan, 0),
  );
  const renovationSubtotalWan = roundWan(
    items
      .filter((item) => item.category === 'renovation')
      .reduce((sum, item) => sum + item.amountWan, 0),
  );
  const otherSubtotalWan = roundWan(
    items
      .filter((item) => item.category === 'other')
      .reduce((sum, item) => sum + item.amountWan, 0),
  );

  const totalCostWan = roundWan(
    houseSubtotalWan + renovationSubtotalWan + otherSubtotalWan,
  );
  const totalBudgetMaxWan = Math.max(0, roundWan(input.totalBudgetMaxWan));
  const budgetUsageRatio =
    totalBudgetMaxWan > 0 ? totalCostWan / totalBudgetMaxWan : Number.POSITIVE_INFINITY;
  const remainingBudgetWan = roundWan(totalBudgetMaxWan - totalCostWan);
  const alertMeta = evaluateBudgetAlert(totalCostWan, totalBudgetMaxWan);

  const allAssumptions = [
    preset.assumptionSummary,
    ...items.filter((item) => item.included).flatMap((item) => item.assumptions),
  ];

  return {
    purchasePriceWan,
    items,
    houseSubtotalWan,
    renovationSubtotalWan,
    otherSubtotalWan,
    totalCostWan,
    loanPrincipalWan,
    monthlyMortgagePaymentWan: mortgage.monthlyPaymentWan,
    totalLoanInterestWan: mortgage.totalInterestWan,
    totalBudgetMaxWan,
    budgetUsageRatio,
    remainingBudgetWan,
    alertLevel: alertMeta.level,
    alertLabel: alertMeta.label,
    alertDescription: alertMeta.description,
    allAssumptions,
  };
}

/**
 * 根據總購屋預算上限，反推「建議房屋成交價上限」（單位：萬元）
 * 保證將回傳值代入 calculateTotalCost 後，總成本不超過 totalBudgetMaxWan。
 */
export function calculateMaxPurchasePrice(
  input: Omit<CostCalculationInput, 'purchasePriceWan'>,
): number {
  const budget = Math.max(0, input.totalBudgetMaxWan);
  if (budget <= 0) {
    return 0;
  }

  const zeroCost = calculateTotalCost({ ...input, purchasePriceWan: 0 }).totalCostWan;
  if (zeroCost >= budget) {
    return 0;
  }

  let low = 0;
  let high = budget;

  // 以 0.1 萬元精度二分搜尋，避免浮點數誤差
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    const result = calculateTotalCost({ ...input, purchasePriceWan: mid });
    if (result.totalCostWan <= budget) {
      low = mid;
    } else {
      high = mid;
    }
  }

  // 無條件捨去至整數萬元，確保回代計算必 <= 總預算
  let candidate = Math.floor(low);
  while (
    candidate > 0 &&
    calculateTotalCost({ ...input, purchasePriceWan: candidate }).totalCostWan >
      budget
  ) {
    candidate -= 1;
  }

  return Math.max(0, candidate);
}

/**
 * 針對單一房源計算三種價格情境：保守／合理議價／積極議價
 * 強制落實規則 6（開價 != 成交價）、規則 7（實價登錄 < 3 筆不憑空估算合理議價）、規則 15（列出所有假設）。
 */
export function calculateThreeScenarios(
  property: PropertyRecord,
  criteria: SearchCriteria,
  overrides?: CostOverrides,
  config?: Partial<CostAssumptionConfig>,
): ThreeScenariosResult {
  const mergedConfig: CostAssumptionConfig = {
    ...DEFAULT_COST_ASSUMPTION_CONFIG,
    ...config,
  };

  const askingPriceWan = property.askingPriceWan.primary;
  const hasAskingPrice =
    typeof askingPriceWan === 'number' &&
    Number.isFinite(askingPriceWan) &&
    askingPriceWan > 0;
  const referencePing =
    property.area.totalPing && property.area.totalPing > 0
      ? property.area.totalPing
      : mergedConfig.referencePing;

  // 依據物件本身屋況評估與使用者目標屋況取較審慎等級（數字較大者代表需更多修繕）
  const gradeOrder = { A: 1, B: 2, C: 3, D: 4 } as const;
  const propertyGrade = property.decorationAssessment.estimatedConditionGrade;
  const effectiveConditionGrade =
    gradeOrder[propertyGrade] >= gradeOrder[criteria.conditionSpec.primaryGrade]
      ? propertyGrade
      : criteria.conditionSpec.primaryGrade;

  const baseInput = {
    totalBudgetMaxWan: criteria.budget.totalBudgetMaxWan,
    conditionGrade: effectiveConditionGrade,
    referencePing,
    includeRenovation: criteria.budget.includeRenovation,
    includeFurnitureAppliances: criteria.budget.includeFurnitureAppliances,
    includeEmergencyReserve: criteria.budget.includeEmergencyReserve,
    includeLoanInterest: criteria.budget.includeLoanInterest,
    useLoan: criteria.budget.useLoan,
    loanRatioPercent: criteria.budget.loanRatioPercent,
    loanYears: criteria.budget.loanYears,
    loanInterestRatePercent: criteria.budget.loanInterestRatePercent,
    overrides,
    config: mergedConfig,
  };

  // 1. 保守情境（接近開價）
  const conservativeRatioPct = Math.round(mergedConfig.conservativePriceRatio * 100);
  let conservative: CostScenarioResult;
  if (!hasAskingPrice) {
    const reasonText =
      '來源未提供刊登開價，依真實性原則不自行猜測或補值，無法計算保守情境總成本。';
    conservative = {
      key: 'conservative',
      label: '保守情境（接近開價）',
      shortLabel: '保守情境',
      description: '須有公開來源之明確開價才可估算保守總成本。',
      isCalculable: false,
      uncalculableReason: reasonText,
      estimatedPurchasePriceWan: null,
      discountRatioFromAsking: null,
      assumptions: [reasonText],
      breakdown: null,
      totalCostWan: null,
      budgetUsageRatio: null,
      alertLevel: null,
    };
  } else {
    const conservativePrice = roundWan(
      askingPriceWan * mergedConfig.conservativePriceRatio,
    );
    const conservativeBreakdown = calculateTotalCost({
      ...baseInput,
      purchasePriceWan: conservativePrice,
    });
    conservative = {
      key: 'conservative',
      label: '保守情境（接近開價）',
      shortLabel: '保守情境',
      description: `以開價 ${askingPriceWan} 萬的 ${conservativeRatioPct}% 估算，評估最安全資金底線。`,
      isCalculable: true,
      uncalculableReason: null,
      estimatedPurchasePriceWan: conservativePrice,
      discountRatioFromAsking: mergedConfig.conservativePriceRatio,
      assumptions: [
        `以主要開價 ${askingPriceWan} 萬元之 ${conservativeRatioPct}%（約 ${conservativePrice} 萬元）作為保守預估成交價（開價不等於成交價）`,
        `修繕基準採屋況等級 ${effectiveConditionGrade}、參考坪數 ${referencePing} 坪`,
      ],
      breakdown: conservativeBreakdown,
      totalCostWan: conservativeBreakdown.totalCostWan,
      budgetUsageRatio: conservativeBreakdown.budgetUsageRatio,
      alertLevel: conservativeBreakdown.alertLevel,
    };
  }

  // 2. 合理議價情境（依周邊實價登錄，樣本 < 3 筆不可估算）
  const sampleCount = property.comparableSales.sampleCount;
  const medianUnitPrice = property.comparableSales.medianUnitPriceWan;
  const hasTotalPing =
    typeof property.area.totalPing === 'number' && property.area.totalPing > 0;
  const isComparableSufficient =
    sampleCount >= MIN_COMPARABLE_SAMPLE_COUNT &&
    typeof medianUnitPrice === 'number' &&
    medianUnitPrice > 0 &&
    hasTotalPing;

  let reasonable: CostScenarioResult;
  if (!isComparableSufficient) {
    const reasons: string[] = [];
    if (sampleCount < MIN_COMPARABLE_SAMPLE_COUNT) {
      reasons.push(
        `周邊實價登錄僅 ${sampleCount} 筆（需至少 ${MIN_COMPARABLE_SAMPLE_COUNT} 筆樣本）`,
      );
    }
    if (!hasTotalPing) {
      reasons.push('物件總坪數未提供');
    }
    if (medianUnitPrice === null) {
      reasons.push('缺少周邊實價中位數單價');
    }
    const reasonText = `${reasons.join('，')}，依真實性原則不憑空估算合理議價。`;

    reasonable = {
      key: 'reasonable',
      label: '合理議價情境（依實價登錄）',
      shortLabel: '合理議價',
      description: '須依據周邊同類型實價登錄樣本（至少 3 筆）推估。',
      isCalculable: false,
      uncalculableReason: reasonText,
      estimatedPurchasePriceWan: null,
      discountRatioFromAsking: null,
      assumptions: [reasonText],
      breakdown: null,
      totalCostWan: null,
      budgetUsageRatio: null,
      alertLevel: null,
    };
  } else {
    const reasonablePrice = roundWan(medianUnitPrice * (property.area.totalPing as number));
    const reasonableBreakdown = calculateTotalCost({
      ...baseInput,
      purchasePriceWan: reasonablePrice,
    });
    const ratioFromAsking =
      hasAskingPrice
        ? Math.round((reasonablePrice / askingPriceWan) * 1000) / 1000
        : null;

    reasonable = {
      key: 'reasonable',
      label: '合理議價情境（依實價登錄）',
      shortLabel: '合理議價',
      description: `依 ${property.comparableSales.periodLabel} 共 ${sampleCount} 筆實價中位數推算。`,
      isCalculable: true,
      uncalculableReason: null,
      estimatedPurchasePriceWan: reasonablePrice,
      discountRatioFromAsking: ratioFromAsking,
      assumptions: [
        `參考 ${property.comparableSales.dataSource}（${property.comparableSales.periodLabel}，樣本數 ${sampleCount} 筆）中位數單價 ${medianUnitPrice} 萬/坪 × 總坪數 ${property.area.totalPing} 坪推估成交價約 ${reasonablePrice} 萬元`,
        `修繕基準採屋況等級 ${effectiveConditionGrade}、參考坪數 ${referencePing} 坪`,
      ],
      breakdown: reasonableBreakdown,
      totalCostWan: reasonableBreakdown.totalCostWan,
      budgetUsageRatio: reasonableBreakdown.budgetUsageRatio,
      alertLevel: reasonableBreakdown.alertLevel,
    };
  }

  // 3. 積極議價情境（假設性壓力測試）
  const aggressiveRatioPct = Math.round(mergedConfig.aggressivePriceRatio * 100);
  let aggressive: CostScenarioResult;
  if (!hasAskingPrice) {
    const reasonText =
      '來源未提供刊登開價，無法進行積極議價情境試算。';
    aggressive = {
      key: 'aggressive',
      label: '積極議價情境（假設試算）',
      shortLabel: '積極議價',
      description: '須有公開來源之明確開價才可試算。',
      isCalculable: false,
      uncalculableReason: reasonText,
      estimatedPurchasePriceWan: null,
      discountRatioFromAsking: null,
      assumptions: [reasonText],
      breakdown: null,
      totalCostWan: null,
      budgetUsageRatio: null,
      alertLevel: null,
    };
  } else {
    const aggressivePrice = roundWan(
      askingPriceWan * mergedConfig.aggressivePriceRatio,
    );
    const aggressiveBreakdown = calculateTotalCost({
      ...baseInput,
      purchasePriceWan: aggressivePrice,
    });
    aggressive = {
      key: 'aggressive',
      label: '積極議價情境（假設試算）',
      shortLabel: '積極議價',
      description: `假設以開價 ${aggressiveRatioPct}% 成交，僅作議價空間參考。`,
      isCalculable: true,
      uncalculableReason: null,
      estimatedPurchasePriceWan: aggressivePrice,
      discountRatioFromAsking: mergedConfig.aggressivePriceRatio,
      assumptions: [
        `【假設性試算】假設以開價 ${askingPriceWan} 萬元之 ${aggressiveRatioPct}%（約 ${aggressivePrice} 萬元）成交，屬高議價難度情境，非市場保證成交價`,
        `修繕基準採屋況等級 ${effectiveConditionGrade}、參考坪數 ${referencePing} 坪`,
      ],
      breakdown: aggressiveBreakdown,
      totalCostWan: aggressiveBreakdown.totalCostWan,
      budgetUsageRatio: aggressiveBreakdown.budgetUsageRatio,
      alertLevel: aggressiveBreakdown.alertLevel,
    };
  }

  return {
    conservative,
    reasonable,
    aggressive,
    primaryScenarioKey: 'conservative',
    comparableSampleCount: sampleCount,
    isComparableSufficient,
  };
}
