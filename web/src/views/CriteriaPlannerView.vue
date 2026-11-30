<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import BudgetAlertBadge from '@/components/common/BudgetAlertBadge.vue';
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
import { useSearchStore } from '@/stores/search.store';
import type {
  ParsedCriteriaProposal,
  ParsedFieldProposal,
} from '@/services/nl-parser.interface';

const router = useRouter();
const criteriaStore = useCriteriaStore();
const costStore = useCostStore();
const previewStore = usePreviewStore();
const searchStore = useSearchStore();

const pendingProposal = ref<ParsedCriteriaProposal | null>(null);
const showInlinePreview = ref(false);
const previewTab = ref<'passed' | 'excluded'>('passed');
const showMobileCostDrawer = ref(false);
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
  nlAppliedMessage.value = `已套用 ${payload.selected.length} 項條件，總成本與試算預覽已同步更新。`;
  pendingProposal.value = null;
}

function handleResetAll() {
  criteriaStore.resetToDefaults();
  costStore.resetAll();
  nlAppliedMessage.value = null;
  validationAlertVisible.value = false;
}

function handleGoToResults(tab: 'live' | 'mock' = 'mock') {
  if (!criteriaStore.validation.valid) {
    validationAlertVisible.value = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  validationAlertVisible.value = false;
  searchStore.setActiveTab(tab);
  router.push('/results');
}

async function handleStartLiveSearch() {
  if (!criteriaStore.validation.valid) {
    validationAlertVisible.value = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  validationAlertVisible.value = false;
  searchStore.setActiveTab('live');
  void searchStore.executeLiveSearch();
  await router.push('/results');
}
</script>

<template>
  <div class="container-xl py-3 py-md-4 hs-main-container">
    <!-- 極簡頁首 -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h1 class="h5 fw-bold text-dark mb-0">購屋條件與總成本試算</h1>
        <p class="small text-secondary mb-0">
          先設定預算與地區，其餘細項按需展開即可
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <button
          type="button"
          class="btn btn-sm btn-light border text-secondary"
          @click="handleResetAll"
        >
          重設
        </button>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary bg-white"
          @click="handleGoToResults('mock')"
        >
          測試假資料（{{ previewStore.stats.passedCount }}/{{ previewStore.stats.totalCount }}）
        </button>
        <button
          type="button"
          class="btn btn-sm btn-primary fw-semibold"
          :disabled="searchStore.isSearching"
          @click="handleStartLiveSearch"
        >
          <span
            v-if="searchStore.isSearching"
            class="spinner-border spinner-border-sm me-1"
            role="status"
            aria-hidden="true"
          ></span>
          <i v-else class="bi bi-search me-1"></i>
          開始搜尋公開房源
        </button>
      </div>
    </div>

    <!-- 驗證錯誤總覽 -->
    <div
      v-if="!criteriaStore.validation.valid || validationAlertVisible"
      class="alert bg-danger-subtle text-danger-emphasis border border-danger-subtle small mb-3 py-2"
      role="alert"
    >
      <div class="fw-bold mb-1">請先修正以下欄位：</div>
      <ul class="mb-0 ps-3">
        <li v-for="(err, idx) in criteriaStore.validation.errorList" :key="idx">
          {{ err }}
        </li>
      </ul>
    </div>

    <!-- 自然語言套用回饋 -->
    <div
      v-if="nlAppliedMessage"
      class="alert bg-success-subtle text-success-emphasis border border-success-subtle alert-dismissible fade show small mb-3 py-2"
    >
      <i class="bi bi-check-circle-fill me-1"></i>{{ nlAppliedMessage }}
      <button
        type="button"
        class="btn-close"
        aria-label="關閉"
        @click="nlAppliedMessage = null"
      ></button>
    </div>

    <!-- 主內容區：桌面雙欄、手機單欄清爽捲動 -->
    <div class="row g-4 align-items-start">
      <div class="col-12 col-lg-7">
        <NaturalLanguageSection @parsed="handleNlParsed" />
        <BudgetSection />
        <LocationCommuteSection />
        <PropertySpecSection />
        <ConditionGradeSection />

        <!-- 精簡假房源預覽摺疊入口 -->
        <section class="hs-card p-3 p-md-4 mb-3">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <h2 class="h6 fw-bold text-dark mb-0">測試房源即時試算預覽</h2>
              <p class="small text-secondary mb-0">
                7 筆邊界假資料：通過
                <strong class="text-success">{{ previewStore.stats.passedCount }}</strong> 筆・淘汰
                <strong class="text-danger">{{ previewStore.stats.excludedCount }}</strong> 筆
              </p>
            </div>
            <div class="d-flex gap-2">
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary bg-white"
                @click="showInlinePreview = !showInlinePreview"
              >
                {{ showInlinePreview ? '收合預覽' : '展開預覽' }}
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-primary bg-white"
                @click="handleGoToResults('mock')"
              >
                完整測試清單
              </button>
              <button
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="searchStore.isSearching"
                @click="handleStartLiveSearch"
              >
                <i class="bi bi-search me-1"></i>開始搜尋公開房源
              </button>
            </div>
          </div>

          <div v-if="showInlinePreview" class="mt-3 pt-3 border-top">
            <div class="btn-group btn-group-sm mb-3" role="group" aria-label="預覽分類切換">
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
                硬性淘汰（{{ previewStore.stats.excludedCount }}）
              </button>
            </div>

            <template v-if="previewTab === 'passed'">
              <div
                v-if="previewStore.passedEvaluations.length === 0"
                class="p-3 rounded-3 bg-light border text-center small text-secondary"
              >
                目前無符合硬性條件的測試物件，系統不降標湊數。
              </div>
              <PropertyPreviewCard
                v-for="ev in previewStore.passedEvaluations"
                :key="ev.property.propertyId"
                :evaluation="ev"
                @customize-cost="previewStore.openPropertyCostDrawer"
              />
            </template>

            <template v-else>
              <PropertyPreviewCard
                v-for="ev in previewStore.excludedEvaluations"
                :key="ev.property.propertyId"
                :evaluation="ev"
                @customize-cost="previewStore.openPropertyCostDrawer"
              />
            </template>
          </div>
        </section>
      </div>

      <!-- 桌面版右側 Sticky 總成本面板 -->
      <div class="col-lg-5 d-none d-lg-block">
        <div class="hs-sticky-panel">
          <CostCalculatorPanel />
        </div>
      </div>
    </div>

    <!-- 手機版固定底部總成本摘要條（不與表單搶版面，點開查看與微調明細） -->
    <div class="hs-mobile-cost-bar d-lg-none px-3 py-2">
      <div class="d-flex align-items-center justify-content-between gap-2">
        <div class="small lh-sm">
          <div class="d-flex align-items-center gap-1 flex-wrap">
            <span class="text-secondary">總成本</span>
            <strong class="text-dark">
              {{ costStore.currentBreakdown.totalCostWan.toLocaleString() }} 萬
            </strong>
            <span class="text-secondary">
              / {{ costStore.currentBreakdown.totalBudgetMaxWan.toLocaleString() }} 萬
            </span>
          </div>
          <div class="mt-1">
            <BudgetAlertBadge
              :level="costStore.currentBreakdown.alertLevel"
              :usage-ratio="costStore.currentBreakdown.budgetUsageRatio"
              compact
            />
          </div>
        </div>

        <button
          type="button"
          class="btn btn-primary btn-sm text-nowrap"
          @click="showMobileCostDrawer = true"
        >
          總成本明細 <i class="bi bi-chevron-up ms-1"></i>
        </button>
      </div>
    </div>

    <!-- 手機版總成本明細 Offcanvas 抽屜 -->
    <div v-if="showMobileCostDrawer" class="d-lg-none">
      <div
        class="offcanvas-backdrop fade show"
        style="z-index: 1040"
        @click="showMobileCostDrawer = false"
      ></div>
      <div
        class="offcanvas offcanvas-bottom show bg-white rounded-top-4"
        tabindex="-1"
        style="visibility: visible; height: 85vh; z-index: 1045"
        aria-labelledby="mobile-cost-drawer-title"
      >
        <div class="offcanvas-header border-bottom py-3">
          <div>
            <h3 id="mobile-cost-drawer-title" class="offcanvas-title h6 fw-bold mb-0">
              購屋總成本即時試算
            </h3>
            <div class="small text-secondary">
              {{ costStore.referencePing }} 坪・{{ criteriaStore.criteria.conditionSpec.primaryGrade }} 級屋況
            </div>
          </div>
          <button
            type="button"
            class="btn-close"
            aria-label="關閉總成本抽屜"
            @click="showMobileCostDrawer = false"
          ></button>
        </div>
        <div class="offcanvas-body">
          <CostCalculatorPanel embedded />
        </div>
      </div>
    </div>

    <NlParseConfirmModal
      :proposal="pendingProposal"
      @close="pendingProposal = null"
      @confirm="handleNlConfirm"
    />

    <PropertyCostDrawer />
  </div>
</template>
