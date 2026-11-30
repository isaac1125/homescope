<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import BudgetSection from '@/features/criteria/BudgetSection.vue';
import LocationCommuteSection from '@/features/criteria/LocationCommuteSection.vue';
import PropertySpecSection from '@/features/criteria/PropertySpecSection.vue';
import ConditionGradeSection from '@/features/criteria/ConditionGradeSection.vue';
import NaturalLanguageSection from '@/features/criteria/NaturalLanguageSection.vue';
import NlParseConfirmModal from '@/features/search/NlParseConfirmModal.vue';
import CostCalculatorPanel from '@/features/cost/CostCalculatorPanel.vue';
import PropertyPreviewCard from '@/features/results/PropertyPreviewCard.vue';
import PropertyCostDrawer from '@/features/results/PropertyCostDrawer.vue';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';
import { usePreviewStore } from '@/stores/preview.store';
import type {
  ParsedCriteriaProposal,
  ParsedFieldProposal,
} from '@/services/nl-parser.interface';

const router = useRouter();
const criteriaStore = useCriteriaStore();
const costStore = useCostStore();
const previewStore = usePreviewStore();

const pendingProposal = ref<ParsedCriteriaProposal | null>(null);
const previewTab = ref<'passed' | 'excluded'>('passed');
const validationAlertVisible = ref(false);
const nlAppliedMessage = ref<string | null>(null);

function handleNlParsed(proposal: ParsedCriteriaProposal) {
  pendingProposal.value = proposal;
}

function handleNlConfirm(payload: {
  selected: ParsedFieldProposal[];
  includeUnrecognized: boolean;
}) {
  const unrecognized =
    payload.includeUnrecognized && pendingProposal.value
      ? pendingProposal.value.unrecognizedNotes
      : [];
  criteriaStore.applyParsedProposals(payload.selected, unrecognized);
  costStore.saveAllDrafts();
  nlAppliedMessage.value = `已套用 ${payload.selected.length} 項條件變更至表單，右側總成本與下方假房源已同步重算。`;
  pendingProposal.value = null;
}

function handleResetAll() {
  criteriaStore.resetToDefaults();
  costStore.resetAll();
  nlAppliedMessage.value = null;
  validationAlertVisible.value = false;
}

function handleGoToResults() {
  if (!criteriaStore.validation.valid) {
    validationAlertVisible.value = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  validationAlertVisible.value = false;
  router.push('/results');
}
</script>

<template>
  <div class="container-xl py-3 py-md-4 hs-main-container">
    <!-- 頂部明亮研究標頭 -->
    <div class="hs-hero-banner p-3 p-md-4 mb-4">
      <div class="row align-items-center g-3">
        <div class="col-12 col-lg-8">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="badge bg-primary-subtle text-primary-emphasis border border-primary-subtle">
              Phase 1・互動式條件設定與總成本試算
            </span>
            <span
              v-if="criteriaStore.lastSavedAt"
              class="badge bg-white text-secondary border fw-normal"
            >
              <i class="bi bi-cloud-check text-success me-1"></i>已自動暫存於本機
            </span>
          </div>
          <h1 class="h4 fw-bold text-dark mb-1">
            HomeScope｜AI 自住購屋研究所
          </h1>
          <p class="text-secondary small mb-0">
            不是只幫你找到「開價看起來買得起」的房子，而是計入稅費、仲介費、修繕、家具家電與緊急預備金，幫你找到真正住得起、住得久的房子。
          </p>
        </div>

        <div class="col-12 col-lg-4 d-flex flex-wrap justify-content-lg-end gap-2">
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm bg-white"
            @click="handleResetAll"
          >
            <i class="bi bi-arrow-counterclockwise me-1"></i>重設預設條件
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="handleGoToResults"
          >
            <i class="bi bi-houses me-1"></i>
            檢視 7 筆試算預覽（通過 {{ previewStore.stats.passedCount }}）
          </button>
        </div>
      </div>
    </div>

    <!-- 驗證錯誤總覽 -->
    <div
      v-if="!criteriaStore.validation.valid || validationAlertVisible"
      class="alert bg-danger-subtle text-danger-emphasis border border-danger-subtle small mb-3"
      role="alert"
    >
      <div class="fw-bold mb-1">
        <i class="bi bi-exclamation-octagon-fill me-1"></i>條件表單尚有欄位需要修正：
      </div>
      <ul class="mb-0 ps-3">
        <li v-for="(err, idx) in criteriaStore.validation.errorList" :key="idx">
          {{ err }}
        </li>
      </ul>
    </div>

    <!-- 自然語言套用回饋 -->
    <div
      v-if="nlAppliedMessage"
      class="alert bg-success-subtle text-success-emphasis border border-success-subtle alert-dismissible fade show small mb-3"
    >
      <i class="bi bi-check-circle-fill me-1"></i>{{ nlAppliedMessage }}
      <button
        type="button"
        class="btn-close"
        aria-label="關閉"
        @click="nlAppliedMessage = null"
      ></button>
    </div>

    <!-- 雙欄主區：左 A-E 表單、右 Sticky 總成本試算面板 -->
    <div class="row g-4 align-items-start">
      <div class="col-12 col-lg-7">
        <NaturalLanguageSection @parsed="handleNlParsed" />
        <BudgetSection />
        <LocationCommuteSection />
        <PropertySpecSection />
        <ConditionGradeSection />
      </div>

      <div class="col-12 col-lg-5">
        <div class="hs-sticky-panel">
          <CostCalculatorPanel />
        </div>
      </div>
    </div>

    <!-- 下方即時邊界測試假房源預覽區 -->
    <section class="mt-4 pt-3 border-top">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 class="h5 fw-bold text-dark mb-1">
            Phase 1 邊界測試假房源即時試算預覽
          </h2>
          <p class="small text-secondary mb-0">
            修改上方任一條件或總成本細項，下方 7 筆邊界測試案例將立即重新計算三情境與硬性過濾。
          </p>
        </div>

        <div class="btn-group btn-group-sm" role="group" aria-label="預覽分類切換">
          <button
            type="button"
            class="btn"
            :class="previewTab === 'passed' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
            @click="previewTab = 'passed'"
          >
            通過硬性條件（{{ previewStore.stats.passedCount }}）
          </button>
          <button
            type="button"
            class="btn"
            :class="previewTab === 'excluded' ? 'btn-danger' : 'btn-outline-secondary bg-white'"
            @click="previewTab = 'excluded'"
          >
            硬性條件淘汰（{{ previewStore.stats.excludedCount }}）
          </button>
        </div>
      </div>

      <div class="alert alert-light border border-info-subtle small d-flex align-items-center gap-2 mb-3">
        <i class="bi bi-info-circle-fill text-info"></i>
        <span>
          <strong>Phase 1 測試用假資料聲明：</strong>以下 7 筆物件為系統邊界驗證用假資料（非真實刊登），專門驗證超預算排除、頂樓排除、樓層缺值顯示「未提供」、實價不足不估算與跨平台開價合併等規則。
        </span>
      </div>

      <template v-if="previewTab === 'passed'">
        <div
          v-if="previewStore.passedEvaluations.length === 0"
          class="hs-card p-4 text-center text-secondary"
        >
          <i class="bi bi-funnel fs-3 d-block mb-2 text-primary"></i>
          <div class="fw-semibold text-dark mb-1">目前沒有通過所有硬性條件的測試物件</div>
          <p class="small mb-0">
            系統誠實回報結果不足，絕不會為了湊數而將超預算或頂樓物件放入推薦清單；您可調整上方總預算或硬性門檻測試變化。
          </p>
        </div>
        <PropertyPreviewCard
          v-for="ev in previewStore.passedEvaluations"
          :key="ev.property.propertyId"
          :evaluation="ev"
          @customize-cost="previewStore.openPropertyCostDrawer"
        />
      </template>

      <template v-else>
        <div
          v-if="previewStore.excludedEvaluations.length === 0"
          class="hs-card p-4 text-center text-secondary small"
        >
          目前沒有被硬性條件淘汰的測試物件。
        </div>
        <PropertyPreviewCard
          v-for="ev in previewStore.excludedEvaluations"
          :key="ev.property.propertyId"
          :evaluation="ev"
          @customize-cost="previewStore.openPropertyCostDrawer"
        />
      </template>
    </section>

    <NlParseConfirmModal
      :proposal="pendingProposal"
      @close="pendingProposal = null"
      @confirm="handleNlConfirm"
    />

    <PropertyCostDrawer />
  </div>
</template>
