import type {
  CostOverrides,
  PropertyRecord,
  SearchCriteria,
} from '@homescope/shared';

export interface CriteriaDraftSnapshot {
  criteria: SearchCriteria;
  globalCostOverrides: CostOverrides;
  propertyCostOverrides: Record<string, CostOverrides>;
  savedAt: string;
}

/**
 * Repository Pattern 資料存取介面
 * Phase 1 實作為 LocalStorageRepository；Phase 2–5 無痛切換為 FirestoreRepository。
 */
export interface HomeScopeRepository {
  loadDraft(): CriteriaDraftSnapshot | null;
  saveDraft(snapshot: CriteriaDraftSnapshot): void;
  clearDraft(): void;
  getMockProperties(): PropertyRecord[];
}
