import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  createDefaultSearchCriteria,
  validateSearchCriteria,
  type BuildingType,
  type CommuteMode,
  type ConditionGrade,
  type LayoutOption,
  type RequirementLevel,
  type SearchCriteria,
  type TopFloorPolicy,
} from '@homescope/shared';
import { homeScopeRepository } from '@/repositories/local-storage.repo';
import type { ParsedFieldProposal } from '@/services/nl-parser.interface';

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const useCriteriaStore = defineStore('criteria', () => {
  const initialDraft = homeScopeRepository.loadDraft();
  const criteria = ref<SearchCriteria>(
    initialDraft?.criteria
      ? clonePlain(initialDraft.criteria)
      : createDefaultSearchCriteria(),
  );
  const lastSavedAt = ref<string | null>(initialDraft?.savedAt ?? null);
  const hasRestoredDraft = ref<boolean>(Boolean(initialDraft));

  const validation = computed(() => validateSearchCriteria(criteria.value));

  function persist(
    globalCostOverrides: Record<string, number | null | undefined> = {},
    propertyCostOverrides: Record<string, Record<string, number | null | undefined>> = {},
  ) {
    const savedAt = new Date().toISOString();
    const existing = homeScopeRepository.loadDraft();
    homeScopeRepository.saveDraft({
      criteria: clonePlain(criteria.value),
      globalCostOverrides:
        Object.keys(globalCostOverrides).length > 0
          ? clonePlain(globalCostOverrides)
          : existing?.globalCostOverrides ?? {},
      propertyCostOverrides:
        Object.keys(propertyCostOverrides).length > 0
          ? clonePlain(propertyCostOverrides)
          : existing?.propertyCostOverrides ?? {},
      savedAt,
    });
    lastSavedAt.value = savedAt;
  }

  function applyParsedProposals(
    selectedProposals: ParsedFieldProposal[],
    unrecognizedNotes: string[] = [],
  ) {
    const now = new Date().toISOString();
    const c = criteria.value;

    for (const item of selectedProposals) {
      switch (item.field) {
        case 'budget.totalBudgetMaxWan':
          c.budget.totalBudgetMaxWan = Number(item.applyValue);
          break;
        case 'budget.includeRenovation':
          c.budget.includeRenovation = Boolean(item.applyValue);
          break;
        case 'location.cities':
          c.location.cities = [...(item.applyValue as string[])];
          break;
        case 'location.districts':
          c.location.districts = [...(item.applyValue as string[])];
          break;
        case 'location.landmarks': {
          const incoming = item.applyValue as string[];
          c.location.landmarks = Array.from(
            new Set([...c.location.landmarks, ...incoming]),
          );
          break;
        }
        case 'location.excludedAreas': {
          const incoming = item.applyValue as string[];
          c.location.excludedAreas = Array.from(
            new Set([...c.location.excludedAreas, ...incoming]),
          );
          break;
        }
        case 'location.commute.destination':
          c.location.commute.destination = String(item.applyValue);
          break;
        case 'location.commute.maxOneWayMinutes':
          c.location.commute.maxOneWayMinutes = Number(item.applyValue);
          break;
        case 'location.commute.modes':
          c.location.commute.modes = [...(item.applyValue as CommuteMode[])];
          break;
        case 'propertySpec.layouts':
          c.propertySpec.layouts = [...(item.applyValue as LayoutOption[])];
          break;
        case 'propertySpec.acceptThreePlusOne':
          c.propertySpec.acceptThreePlusOne = Boolean(item.applyValue);
          break;
        case 'propertySpec.buildingTypes':
          c.propertySpec.buildingTypes = [...(item.applyValue as BuildingType[])];
          break;
        case 'propertySpec.minTotalPing':
          c.propertySpec.minTotalPing = Number(item.applyValue);
          break;
        case 'propertySpec.maxBuildingAge':
          c.propertySpec.maxBuildingAge = Number(item.applyValue);
          break;
        case 'propertySpec.floor.elevatorPolicy':
          c.propertySpec.floor.elevatorPolicy = item.applyValue as RequirementLevel;
          if (c.propertySpec.floor.elevatorPolicy === 'required') {
            c.propertySpec.floor.acceptWalkupApartment = false;
            c.propertySpec.floor.acceptFourthFifthWalkup = false;
          }
          break;
        case 'propertySpec.floor.topFloorPolicy':
          c.propertySpec.floor.topFloorPolicy = item.applyValue as TopFloorPolicy;
          break;
        case 'propertySpec.floor.groundFloorPolicy':
          c.propertySpec.floor.groundFloorPolicy = item.applyValue as
            | 'acceptable'
            | 'exclude';
          break;
        case 'propertySpec.floor.acceptFourthFifthWalkup':
          c.propertySpec.floor.acceptFourthFifthWalkup = Boolean(item.applyValue);
          break;
        case 'conditionSpec.primaryGrade': {
          const grade = item.applyValue as ConditionGrade;
          c.conditionSpec.primaryGrade = grade;
          if (!c.conditionSpec.acceptableGrades.includes(grade)) {
            c.conditionSpec.acceptableGrades.push(grade);
          }
          break;
        }
        case 'conditionSpec.customRequirements': {
          const notes = item.applyValue as string[];
          const merged = [c.conditionSpec.customRequirements, ...notes]
            .map((s) => s.trim())
            .filter(Boolean);
          c.conditionSpec.customRequirements = Array.from(new Set(merged)).join('、');
          break;
        }
        default:
          break;
      }

      c.parsedFromTextLog.unshift({
        id: `${item.id}_${Date.now()}`,
        snippet: item.snippet,
        field: item.field,
        label: item.label,
        summary: item.summary,
        constraintType: item.constraintType,
        appliedAt: now,
      });
    }

    if (unrecognizedNotes.length > 0) {
      const merged = [c.conditionSpec.customRequirements, ...unrecognizedNotes]
        .map((s) => s.trim())
        .filter(Boolean);
      c.conditionSpec.customRequirements = Array.from(new Set(merged)).join('；');
    }

    // 保留最近 20 筆解析對應紀錄
    c.parsedFromTextLog = c.parsedFromTextLog.slice(0, 20);
    persist();
  }

  function removeParsedLog(id: string) {
    criteria.value.parsedFromTextLog = criteria.value.parsedFromTextLog.filter(
      (item) => item.id !== id,
    );
    persist();
  }

  function resetToDefaults() {
    criteria.value = createDefaultSearchCriteria();
    homeScopeRepository.clearDraft();
    lastSavedAt.value = null;
    hasRestoredDraft.value = false;
  }

  return {
    criteria,
    validation,
    lastSavedAt,
    hasRestoredDraft,
    persist,
    applyParsedProposals,
    removeParsedLog,
    resetToDefaults,
  };
});
