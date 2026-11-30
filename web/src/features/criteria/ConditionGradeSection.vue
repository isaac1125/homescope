<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CONDITION_GRADE_PRESETS,
  type ConditionGrade,
} from '@homescope/shared';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const showAdvanced = ref(false);
const conditionSpec = computed(() => criteriaStore.criteria.conditionSpec);
const grades: ConditionGrade[] = ['A', 'B', 'C', 'D'];

const quickRequirementTags = [
  '不要漏水',
  '不要壁癌',
  '水電管線正常',
  '不想花時間監工',
  '衛浴開窗',
  '不要豪華包覆裝潢',
];

function selectPrimaryGrade(grade: ConditionGrade) {
  conditionSpec.value.primaryGrade = grade;
  if (!conditionSpec.value.acceptableGrades.includes(grade)) {
    conditionSpec.value.acceptableGrades.push(grade);
  }
  costStore.saveAllDrafts();
}

function appendQuickTag(tag: string) {
  const current = conditionSpec.value.customRequirements.trim();
  if (current.includes(tag)) return;
  conditionSpec.value.customRequirements = current ? `${current}、${tag}` : tag;
  costStore.saveAllDrafts();
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">D</span>
        <div>
          <h2 class="h6 fw-bold mb-0">裝潢與屋況等級</h2>
          <p class="text-secondary small mb-0">
            選擇目標屋況等級，右側總成本試算將即時連動對應的預設修繕與預備金假設
          </p>
        </div>
      </div>
    </div>

    <div class="row g-2">
      <div v-for="grade in grades" :key="grade" class="col-12 col-sm-6">
        <button
          type="button"
          class="w-100 text-start p-3 rounded-3 border bg-white h-100"
          :class="
            conditionSpec.primaryGrade === grade
              ? 'border-primary bg-primary-subtle bg-opacity-25 shadow-sm'
              : 'border-light-subtle'
          "
          @click="selectPrimaryGrade(grade)"
        >
          <div class="d-flex align-items-center justify-content-between mb-1">
            <span class="fw-bold small text-dark">
              {{ CONDITION_GRADE_PRESETS[grade].title }}
            </span>
            <i
              v-if="conditionSpec.primaryGrade === grade"
              class="bi bi-check-circle-fill text-primary"
            ></i>
          </div>
          <p class="small text-secondary mb-1">
            {{ CONDITION_GRADE_PRESETS[grade].description }}
          </p>
          <div class="text-primary small fw-medium" style="font-size: 0.75rem">
            {{ CONDITION_GRADE_PRESETS[grade].assumptionSummary }}
          </div>
        </button>
      </div>
    </div>

    <div class="mt-3">
      <button
        type="button"
        class="btn btn-sm btn-link text-decoration-none px-0 d-inline-flex align-items-center gap-1"
        @click="showAdvanced = !showAdvanced"
      >
        <i class="bi" :class="showAdvanced ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        <span>{{ showAdvanced ? '收合屋況補充條件' : '展開進階設定（屋況底線與快捷膠囊）' }}</span>
      </button>

      <div v-if="showAdvanced" class="mt-2 p-3 rounded-3 bg-light border">
        <div class="d-flex flex-wrap gap-1 mb-2">
          <button
            v-for="tag in quickRequirementTags"
            :key="tag"
            type="button"
            class="btn btn-sm bg-white border text-secondary rounded-pill"
            @click="appendQuickTag(tag)"
          >
            + {{ tag }}
          </button>
        </div>
        <label for="condition-custom-notes" class="form-label small fw-semibold">
          屋況補充要求
        </label>
        <textarea
          id="condition-custom-notes"
          v-model="conditionSpec.customRequirements"
          rows="2"
          class="form-control form-control-sm"
          placeholder="例：不要漏水、不要壁癌、希望管線正常可直接整理入住"
          @input="costStore.saveAllDrafts()"
        ></textarea>
      </div>
    </div>
  </section>
</template>
