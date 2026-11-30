import type { PropertyRecord } from '@homescope/shared';
import { MOCK_PHASE1_PROPERTIES } from '@/data/mock-properties';
import type { CriteriaDraftSnapshot, HomeScopeRepository } from './types';

const STORAGE_KEY = 'homescope:phase1:draft:v1';

export class LocalStorageRepository implements HomeScopeRepository {
  loadDraft(): CriteriaDraftSnapshot | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CriteriaDraftSnapshot;
      if (!parsed || !parsed.criteria || !parsed.criteria.budget) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  saveDraft(snapshot: CriteriaDraftSnapshot): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // 略過私密模式或儲存上限例外，不中斷前端互動
    }
  }

  clearDraft(): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // no-op
    }
  }

  getMockProperties(): PropertyRecord[] {
    return MOCK_PHASE1_PROPERTIES;
  }
}

export const homeScopeRepository: HomeScopeRepository =
  new LocalStorageRepository();
