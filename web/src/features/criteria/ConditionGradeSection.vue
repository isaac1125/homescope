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

const isExpanded = ref(false);
const conditionSpec = computed(() => criteriaStore.criteria.conditionSpec);
const grades: ConditionGrade[] = ['A', 'B', 'C', 'D'];

const quickRequirementTags = [
  '不要漏水',
  '不要壁癌',
  '水電管線正常',
  '不想花時間監工',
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
    <button
      type="button"
      class="hs-collapse-trigger"
      :aria-expanded="isExpanded"
      @click="isExpanded = !isExpanded"
    >
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">D</span>
        <h2 class="h6 fw-bold mb-0">裝潢與屋況等級</h2>
      </div>
      <span class="d-inline-flex align-items-center gap-2 small text-secondary">
        <span class="fw-semibold text-primary">
          {{ CONDITION_GRADE_PRESETS[conditionSpec.primaryGrade].shortLabel }}
        </span>
        <i class="bi" :class="isExpanded ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
      </span>
    </button>

    <div v-if="isExpanded" class="mt-3 pt-3 border-top">
      <div class="row g-2 mb-3">
        <div v-for="grade in grades" :key="grade" class="col-12 col-sm-6">
          <button
            type="button"
            class="w-100 text-start p-3 rounded-3 border bg-white h-100"
            :class="
              conditionSpec.primaryGrade === grade
                ? 'border-primary bg-primary-subtle bg-opacity-25'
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
            <p class="small text-secondary mb-0">
              {{ CONDITION_GRADE_PRESETS[grade].description }}
            </p>
          </button>
        </div>
      </div>

      <div class="d-flex flex-wrap gap-1 mb-2">
        <button
          v-for="tag in quickRequirementTags"
          :key="tag"
          type="button"
          class="btn btn-sm bg-light border text-secondary rounded-pill"
          @click="appendQuickTag(tag)"
        >
          + {{ tag }}
        </button>
      </div>
      <textarea
        id="condition-custom-notes"
        v-model="conditionSpec.customRequirements"
        rows="2"
        class="form-control form-control-sm"
        placeholder="屋況補充要求（例：不要漏水、不要壁癌）"
        @input="costStore.saveAllDrafts()"
      ></textarea>
    </div>
  </section>
</template>
