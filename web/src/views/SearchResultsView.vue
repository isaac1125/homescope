<script setup lang="ts">
import { computed, ref } from 'vue';
import PropertyPreviewCard from '@/features/results/PropertyPreviewCard.vue';
import PropertyCostDrawer from '@/features/results/PropertyCostDrawer.vue';
import { usePreviewStore } from '@/stores/preview.store';
import { useCriteriaStore } from '@/stores/criteria.store';

const previewStore = usePreviewStore();
const criteriaStore = useCriteriaStore();

const filterMode = ref<'all' | 'passed' | 'excluded'>('all');

const displayedEvaluations = computed(() => {
  if (filterMode.value === 'passed') return previewStore.passedEvaluations;
  if (filterMode.value === 'excluded') return previewStore.excludedEvaluations;
  return [
    ...previewStore.passedEvaluations,
    ...previewStore.excludedEvaluations,
  ];
});
</script>

<template>
  <div class="container-xl py-3 py-md-4 hs-main-container">
    <div class="hs-hero-banner p-3 p-md-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle mb-2">
            Phase 1 假資料試算預覽（非真實刊登）
          </span>
          <h1 class="h4 fw-bold text-dark mb-1">邊界測試房源即時試算清單</h1>
          <p class="small text-secondary mb-0">
            目前條件：總預算上限
            <strong>{{ criteriaStore.criteria.budget.totalBudgetMaxWan.toLocaleString() }} 萬元</strong>
            ・目標屋況 <strong>{{ criteriaStore.criteria.conditionSpec.primaryGrade }} 級</strong>
            ・頂樓政策
            <strong>
              {{
                criteriaStore.criteria.propertySpec.floor.topFloorPolicy === 'exclude'
                  ? '完全排除頂樓'
                  : criteriaStore.criteria.propertySpec.floor.topFloorPolicy === 'avoid'
                    ? '不希望頂樓'
                    : '可接受頂樓'
              }}
            </strong>
          </p>
        </div>

        <RouterLink to="/" class="btn btn-outline-primary btn-sm bg-white">
          <i class="bi bi-sliders2 me-1"></i>返回調整條件與總成本
        </RouterLink>
      </div>
    </div>

    <!-- 統計總覽卡 -->
    <div class="row g-2 g-md-3 mb-4">
      <div class="col-6 col-md-3">
        <div class="hs-card p-3 h-100">
          <div class="small text-secondary">測試案例總數</div>
          <div class="fs-4 fw-bold text-dark">{{ previewStore.stats.totalCount }} 筆</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="hs-card p-3 h-100">
          <div class="small text-secondary">通過硬性條件</div>
          <div class="fs-4 fw-bold text-success">{{ previewStore.stats.passedCount }} 筆</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="hs-card p-3 h-100">
          <div class="small text-secondary">硬性淘汰（含超預算）</div>
          <div class="fs-4 fw-bold text-danger">{{ previewStore.stats.excludedCount }} 筆</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="hs-card p-3 h-100">
          <div class="small text-secondary">資料缺值待確認</div>
          <div class="fs-4 fw-bold text-warning-emphasis">{{ previewStore.stats.uncertainCount }} 筆</div>
        </div>
      </div>
    </div>

    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div class="btn-group btn-group-sm" role="group">
        <button
          type="button"
          class="btn"
          :class="filterMode === 'all' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
          @click="filterMode = 'all'"
        >
          全部（{{ previewStore.stats.totalCount }}）
        </button>
        <button
          type="button"
          class="btn"
          :class="filterMode === 'passed' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
          @click="filterMode = 'passed'"
        >
          僅看通過（{{ previewStore.stats.passedCount }}）
        </button>
        <button
          type="button"
          class="btn"
          :class="filterMode === 'excluded' ? 'btn-danger' : 'btn-outline-secondary bg-white'"
          @click="filterMode = 'excluded'"
        >
          僅看淘汰（{{ previewStore.stats.excludedCount }}）
        </button>
      </div>

      <span class="small text-secondary">
        點擊任一卡片的「微調此件成本」可針對單一物件客製覆寫稅費或修繕費
      </span>
    </div>

    <PropertyPreviewCard
      v-for="ev in displayedEvaluations"
      :key="ev.property.propertyId"
      :evaluation="ev"
      @customize-cost="previewStore.openPropertyCostDrawer"
    />

    <PropertyCostDrawer />
  </div>
</template>
