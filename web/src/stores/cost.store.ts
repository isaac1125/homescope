import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  calculateMaxPurchasePrice,
  calculateTotalCost,
  DEFAULT_COST_ASSUMPTION_CONFIG,
  type CostOverrides,
  type OverridableCostItemKey,
} from '@homescope/shared';
import { homeScopeRepository } from '@/repositories/local-storage.repo';
import { useCriteriaStore } from './criteria.store';

export const useCostStore = defineStore('cost', () => {
  const criteriaStore = useCriteriaStore();
  const initialDraft = homeScopeRepository.loadDraft();

  const globalOverrides = ref<CostOverrides>(
    initialDraft?.globalCostOverrides
      ? { ...initialDraft.globalCostOverrides }
      : {},
  );
  const propertyOverrides = ref<Record<string, CostOverrides>>(
    initialDraft?.propertyCostOverrides
      ? (JSON.parse(JSON.stringify(initialDraft.propertyCostOverrides)) as Record<
          string,
          CostOverrides
        >)
      : {},
  );

  const referencePing = computed(() => {
    const { minTotalPing, maxTotalPing } = criteriaStore.criteria.propertySpec;
    if (minTotalPing && maxTotalPing && minTotalPing <= maxTotalPing) {
      return Math.round(((minTotalPing + maxTotalPing) / 2) * 10) / 10;
    }
    if (minTotalPing && minTotalPing > 0) return minTotalPing;
    if (maxTotalPing && maxTotalPing > 0) return maxTotalPing;
    return DEFAULT_COST_ASSUMPTION_CONFIG.referencePing;
  });

  const baseCalcParams = computed(() => {
    const { budget, conditionSpec } = criteriaStore.criteria;
    return {
      totalBudgetMaxWan: budget.totalBudgetMaxWan,
      conditionGrade: conditionSpec.primaryGrade,
      referencePing: referencePing.value,
      includeRenovation: budget.includeRenovation,
      includeFurnitureAppliances: budget.includeFurnitureAppliances,
      includeEmergencyReserve: budget.includeEmergencyReserve,
      includeLoanInterest: budget.includeLoanInterest,
      useLoan: budget.useLoan,
      loanRatioPercent: budget.loanRatioPercent,
      loanYears: budget.loanYears,
      loanInterestRatePercent: budget.loanInterestRatePercent,
      overrides: globalOverrides.value,
    };
  });

  const recommendedPurchasePriceMaxWan = computed(() =>
    calculateMaxPurchasePrice(baseCalcParams.value),
  );

  const effectivePurchasePriceWan = computed(() => {
    if (criteriaStore.criteria.budget.purchasePriceMode === 'auto') {
      return recommendedPurchasePriceMaxWan.value;
    }
    return Math.max(0, criteriaStore.criteria.budget.purchasePriceMaxWan || 0);
  });

  const currentBreakdown = computed(() =>
    calculateTotalCost({
      ...baseCalcParams.value,
      purchasePriceWan: effectivePurchasePriceWan.value,
    }),
  );

  const overriddenKeys = computed(() =>
    (Object.keys(globalOverrides.value) as OverridableCostItemKey[]).filter(
      (k) => typeof globalOverrides.value[k] === 'number',
    ),
  );

  function saveAllDrafts() {
    criteriaStore.persist(globalOverrides.value, propertyOverrides.value);
  }

  function setGlobalOverride(key: OverridableCostItemKey, value: number | null) {
    if (value === null || !Number.isFinite(value) || value < 0) {
      const next = { ...globalOverrides.value };
      delete next[key];
      globalOverrides.value = next;
    } else {
      globalOverrides.value = {
        ...globalOverrides.value,
        [key]: Math.round(value * 10) / 10,
      };
    }
    saveAllDrafts();
  }

  function resetGlobalOverride(key: OverridableCostItemKey) {
    setGlobalOverride(key, null);
  }

  function resetAllGlobalOverrides() {
    globalOverrides.value = {};
    saveAllDrafts();
  }

  function getEffectiveOverridesForProperty(propertyId: string): CostOverrides {
    return {
      ...globalOverrides.value,
      ...(propertyOverrides.value[propertyId] ?? {}),
    };
  }

  function setPropertyOverride(
    propertyId: string,
    key: OverridableCostItemKey,
    value: number | null,
  ) {
    const current = { ...(propertyOverrides.value[propertyId] ?? {}) };
    if (value === null || !Number.isFinite(value) || value < 0) {
      delete current[key];
    } else {
      current[key] = Math.round(value * 10) / 10;
    }
    propertyOverrides.value = {
      ...propertyOverrides.value,
      [propertyId]: current,
    };
    saveAllDrafts();
  }

  function resetPropertyOverrides(propertyId: string) {
    const next = { ...propertyOverrides.value };
    delete next[propertyId];
    propertyOverrides.value = next;
    saveAllDrafts();
  }

  function resetAll() {
    globalOverrides.value = {};
    propertyOverrides.value = {};
  }

  return {
    globalOverrides,
    propertyOverrides,
    referencePing,
    recommendedPurchasePriceMaxWan,
    effectivePurchasePriceWan,
    currentBreakdown,
    overriddenKeys,
    setGlobalOverride,
    resetGlobalOverride,
    resetAllGlobalOverrides,
    getEffectiveOverridesForProperty,
    setPropertyOverride,
    resetPropertyOverrides,
    resetAll,
    saveAllDrafts,
  };
});
