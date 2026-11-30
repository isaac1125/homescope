import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  calculateThreeScenarios,
  evaluateHardFilters,
  type PropertyEvaluationResult,
  type SearchApiResponse,
  type SearchListingStatusSummary,
} from '@homescope/shared';
import { requestLivePropertySearch } from '@/services/search-api';
import { useCriteriaStore } from './criteria.store';
import { useCostStore } from './cost.store';

export type ResultsSourceTab = 'live' | 'mock';

export const useSearchStore = defineStore('search', () => {
  const criteriaStore = useCriteriaStore();
  const costStore = useCostStore();

  const activeTab = ref<ResultsSourceTab>('live');
  const isSearching = ref(false);
  const lastResponse = ref<SearchApiResponse | null>(null);
  const networkError = ref<string | null>(null);

  const liveEvaluations = computed<PropertyEvaluationResult[]>(() => {
    const properties = lastResponse.value?.properties ?? [];
    const criteria = criteriaStore.criteria;

    return properties.map((property) => {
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

  const passedLiveEvaluations = computed(() =>
    liveEvaluations.value.filter((item) => item.hardFilter.passed),
  );

  const excludedLiveEvaluations = computed(() =>
    liveEvaluations.value.filter((item) => !item.hardFilter.passed),
  );

  const insufficientDataLiveEvaluations = computed(() =>
    liveEvaluations.value.filter(
      (item) =>
        item.hardFilter.uncertainChecks.length > 0 ||
        item.property.askingPriceWan.primary === null ||
        (item.property.missingFields?.length ?? 0) >= 4,
    ),
  );

  const liveStats = computed(() => {
    const base = lastResponse.value?.stats;
    const statusSummary: SearchListingStatusSummary = {
      activeConfirmed: 0,
      searchVisibleUnverified: 0,
      linkBroken: 0,
      delisted: 0,
      unknown: 0,
    };

    for (const ev of liveEvaluations.value) {
      switch (ev.property.listingStatus) {
        case 'active_confirmed':
          statusSummary.activeConfirmed += 1;
          break;
        case 'search_visible_unverified':
        case 'listed_in_search_unverified':
          statusSummary.searchVisibleUnverified += 1;
          break;
        case 'link_broken':
        case 'page_invalid':
          statusSummary.linkBroken += 1;
          break;
        case 'delisted':
          statusSummary.delisted += 1;
          break;
        default:
          statusSummary.unknown += 1;
          break;
      }
    }

    return {
      totalRawCandidates: base?.totalRawCandidates ?? 0,
      filteredUnverifiedUrlCount: base?.filteredUnverifiedUrlCount ?? 0,
      mergedUniqueCount: liveEvaluations.value.length,
      passedHardFilterCount: passedLiveEvaluations.value.length,
      excludedHardFilterCount: excludedLiveEvaluations.value.length,
      overBudgetCount: liveEvaluations.value.filter(
        (item) => item.primaryAlertLevel === 'over_budget',
      ).length,
      insufficientDataCount: insufficientDataLiveEvaluations.value.length,
      suspectedDuplicateCount: liveEvaluations.value.filter(
        (item) => item.property.dedupeStatus === 'suspected_duplicate',
      ).length,
      listingStatusSummary: statusSummary,
    };
  });

  function setActiveTab(tab: ResultsSourceTab) {
    activeTab.value = tab;
  }

  async function executeLiveSearch() {
    activeTab.value = 'live';
    isSearching.value = true;
    networkError.value = null;

    try {
      const response = await requestLivePropertySearch({
        criteria: criteriaStore.criteria,
        checkListingStatus: true,
      });
      lastResponse.value = response;
      return response;
    } catch (error) {
      networkError.value =
        error instanceof Error
          ? `無法連線至搜尋 API：${error.message}`
          : '無法連線至搜尋 API，請稍後再試。';
      return null;
    } finally {
      isSearching.value = false;
    }
  }

  function clearSearchResult() {
    lastResponse.value = null;
    networkError.value = null;
  }

  return {
    activeTab,
    isSearching,
    lastResponse,
    networkError,
    liveEvaluations,
    passedLiveEvaluations,
    excludedLiveEvaluations,
    insufficientDataLiveEvaluations,
    liveStats,
    setActiveTab,
    executeLiveSearch,
    clearSearchResult,
  };
});
