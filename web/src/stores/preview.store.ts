import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  calculateThreeScenarios,
  evaluateHardFilters,
  type PropertyEvaluationResult,
} from '@homescope/shared';
import { homeScopeRepository } from '@/repositories/local-storage.repo';
import { useCriteriaStore } from './criteria.store';
import { useCostStore } from './cost.store';
import { useSearchStore } from './search.store';

export const usePreviewStore = defineStore('preview', () => {
  const criteriaStore = useCriteriaStore();
  const costStore = useCostStore();
  const searchStore = useSearchStore();

  const mockProperties = ref(homeScopeRepository.getMockProperties());
  const selectedPropertyIdForDrawer = ref<string | null>(null);

  const evaluations = computed<PropertyEvaluationResult[]>(() => {
    const criteria = criteriaStore.criteria;
    return mockProperties.value.map((property) => {
      const mergedOverrides = costStore.getEffectiveOverridesForProperty(
        property.propertyId,
      );
      const scenarios = calculateThreeScenarios(
        property,
        criteria,
        mergedOverrides,
      );
      const primaryTotalCostWan = scenarios.conservative.totalCostWan;
      const primaryAlertLevel = scenarios.conservative.alertLevel;
      const primaryBudgetUsageRatio = scenarios.conservative.budgetUsageRatio;

      const hardFilter = evaluateHardFilters(
        property,
        criteria,
        primaryTotalCostWan,
      );

      return {
        property,
        scenarios,
        hardFilter,
        primaryAlertLevel,
        primaryTotalCostWan,
        primaryBudgetUsageRatio,
      };
    });
  });

  const passedEvaluations = computed(() =>
    evaluations.value.filter((item) => item.hardFilter.passed),
  );

  const excludedEvaluations = computed(() =>
    evaluations.value.filter((item) => !item.hardFilter.passed),
  );

  const stats = computed(() => ({
    totalCount: evaluations.value.length,
    passedCount: passedEvaluations.value.length,
    excludedCount: excludedEvaluations.value.length,
    overBudgetCount: evaluations.value.filter(
      (item) => item.primaryAlertLevel === 'over_budget',
    ).length,
    uncertainCount: passedEvaluations.value.filter(
      (item) => item.hardFilter.uncertainChecks.length > 0,
    ).length,
  }));

  const selectedEvaluation = computed(
    () =>
      searchStore.liveEvaluations.find(
        (item) => item.property.propertyId === selectedPropertyIdForDrawer.value,
      ) ??
      evaluations.value.find(
        (item) => item.property.propertyId === selectedPropertyIdForDrawer.value,
      ) ??
      null,
  );

  function openPropertyCostDrawer(propertyId: string) {
    selectedPropertyIdForDrawer.value = propertyId;
  }

  function closePropertyCostDrawer() {
    selectedPropertyIdForDrawer.value = null;
  }

  return {
    mockProperties,
    evaluations,
    passedEvaluations,
    excludedEvaluations,
    stats,
    selectedPropertyIdForDrawer,
    selectedEvaluation,
    openPropertyCostDrawer,
    closePropertyCostDrawer,
  };
});
