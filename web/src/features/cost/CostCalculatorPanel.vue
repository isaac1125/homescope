<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CostCategory, OverridableCostItemKey } from '@homescope/shared';
import BudgetAlertBadge from '@/components/common/BudgetAlertBadge.vue';
import { useCostStore } from '@/stores/cost.store';
import { useCriteriaStore } from '@/stores/criteria.store';

withDefaults(
  defineProps<{
    embedded?: boolean;
  }>(),
  {
    embedded: false,
  },
);

const costStore = useCostStore();
const criteriaStore = useCriteriaStore();

const activeCategory = ref<CostCategory>('house');
const showAssumptions = ref(false);

const breakdown = computed(() => costStore.currentBreakdown);

const categoryMeta: Array<{
  key: CostCategory;
  label: string;
  subtotal: () => number;
}> = [
  { key: 'house', label: 'A. 房屋稅費', subtotal: () => breakdown.value.houseSubtotalWan },
  { key: 'renovation', label: 'B. 修繕', subtotal: () => breakdown.value.renovationSubtotalWan },
  { key: 'other', label: 'C. 家具預備金', subtotal: () => breakdown.value.otherSubtotalWan },
];

const filteredItems = computed(() =>
  breakdown.value.items.filter((item) => item.category === activeCategory.value),
);

const progressPercent = computed(() => {
  if (!Number.isFinite(breakdown.value.budgetUsageRatio)) return 100;
  return Math.min(100, Math.max(0, Math.round(breakdown.value.budgetUsageRatio * 1000) / 10));
});

const progressBarClass = computed(() => {
  switch (breakdown.value.alertLevel) {
    case 'green':
      return 'bg-success';
    case 'yellow':
      return 'bg-warning';
    case 'red':
    case 'over_budget':
    default:
      return 'bg-danger';
  }
});

const alertBoxClass = computed(() => {
  switch (breakdown.value.alertLevel) {
    case 'green':
      return 'bg-success-subtle text-success-emphasis border-success-subtle';
    case 'yellow':
      return 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
    case 'red':
    case 'over_budget':
    default:
      return 'bg-danger-subtle text-danger-emphasis border-danger-subtle';
  }
});

function handleOverrideInput(key: OverridableCostItemKey, event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  if (raw.trim() === '') {
    costStore.resetGlobalOverride(key);
    return;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    costStore.setGlobalOverride(key, num);
  }
}
</script>

<template>
  <aside :class="embedded ? '' : 'hs-card p-3 p-md-4'">
    <div v-if="!embedded" class="d-flex align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h2 class="h6 fw-bold mb-0 d-flex align-items-center gap-2">
          <i class="bi bi-calculator text-primary"></i>
          <span>總成本試算</span>
        </h2>
        <div class="small text-secondary">
          {{ costStore.referencePing }} 坪・{{ criteriaStore.criteria.conditionSpec.primaryGrade }} 級屋況
        </div>
      </div>
      <BudgetAlertBadge
        :level="breakdown.alertLevel"
        :usage-ratio="breakdown.budgetUsageRatio"
        compact
      />
    </div>

    <!-- 核心數字摘要 -->
    <div class="p-3 rounded-3 mb-3 border" style="background-color: #f0f9ff; border-color: #bae6fd !important">
      <div class="row g-2 align-items-end">
        <div class="col-7">
          <div class="small text-secondary">預估購屋總成本</div>
          <div class="fs-3 fw-bold text-dark lh-sm">
            {{ breakdown.totalCostWan.toLocaleString() }}
            <span class="fs-6 fw-normal text-secondary">萬元</span>
          </div>
        </div>
        <div class="col-5 text-end">
          <div class="small text-secondary">預算上限</div>
          <div class="fw-bold text-primary">
            {{ breakdown.totalBudgetMaxWan.toLocaleString() }} 萬
          </div>
          <div
            class="small"
            :class="breakdown.remainingBudgetWan >= 0 ? 'text-success-emphasis' : 'text-danger fw-semibold'"
          >
            {{
              breakdown.remainingBudgetWan >= 0
                ? `尚餘 ${breakdown.remainingBudgetWan.toLocaleString()} 萬`
                : `超支 ${Math.abs(breakdown.remainingBudgetWan).toLocaleString()} 萬`
            }}
          </div>
        </div>
      </div>

      <div class="progress mt-2 bg-white border" style="height: 8px">
        <div
          class="progress-bar"
          :class="progressBarClass"
          role="progressbar"
          :style="{ width: `${progressPercent}%` }"
          :aria-valuenow="progressPercent"
          aria-valuemin="0"
          aria-valuemax="100"
        ></div>
      </div>

      <div class="d-flex justify-content-between small text-secondary mt-1" style="font-size: 0.72rem">
        <span>0%</span>
        <span>85% 綠/黃</span>
        <span>95% 黃/紅</span>
        <span>100%</span>
      </div>
    </div>

    <div class="alert border py-2 px-3 small mb-3" :class="alertBoxClass">
      <span class="fw-semibold">{{ breakdown.alertLabel }}</span>：{{ breakdown.alertDescription }}
    </div>

    <!-- 反推成交價與房貸摘要 -->
    <div class="row g-2 mb-3">
      <div class="col-6">
        <div class="p-2 rounded-3 bg-light border h-100">
          <div class="small text-secondary">建議成交價上限</div>
          <div class="fw-bold text-primary">
            {{ costStore.recommendedPurchasePriceMaxWan.toLocaleString() }} 萬
          </div>
        </div>
      </div>
      <div class="col-6">
        <div class="p-2 rounded-3 bg-light border h-100">
          <div class="small text-secondary">
            {{ criteriaStore.criteria.budget.useLoan ? '預估房貸月付' : '付款方式' }}
          </div>
          <div class="fw-bold text-dark">
            {{
              criteriaStore.criteria.budget.useLoan
                ? `${breakdown.monthlyMortgagePaymentWan.toFixed(2)} 萬/月`
                : '全額現金'
            }}
          </div>
        </div>
      </div>
    </div>

    <!-- 三大分類頁籤 -->
    <div class="d-flex justify-content-between align-items-center mb-2">
      <span class="small fw-semibold text-dark">各細項微調（萬元）</span>
      <button
        v-if="costStore.overriddenKeys.length > 0"
        type="button"
        class="btn btn-sm btn-link text-decoration-none p-0 small"
        @click="costStore.resetAllGlobalOverrides()"
      >
        還原預設（{{ costStore.overriddenKeys.length }}）
      </button>
    </div>

    <ul class="nav nav-pills nav-fill gap-1 bg-light p-1 rounded-3 border mb-3" role="tablist">
      <li v-for="cat in categoryMeta" :key="cat.key" class="nav-item" role="presentation">
        <button
          type="button"
          class="nav-link py-1 px-2 small"
          :class="activeCategory === cat.key ? 'active bg-primary text-white' : 'text-secondary'"
          @click="activeCategory = cat.key"
        >
          <div>{{ cat.label }}</div>
          <div class="fw-bold" style="font-size: 0.76rem">
            {{ cat.subtotal().toLocaleString() }} 萬
          </div>
        </button>
      </li>
    </ul>

    <!-- 細項列表（每項皆可覆寫） -->
    <div class="d-flex flex-column gap-2 mb-3">
      <div
        v-for="item in filteredItems"
        :key="item.key"
        class="p-2 rounded-3 border bg-white"
        :class="{ 'opacity-50': !item.included }"
      >
        <div class="d-flex align-items-center justify-content-between gap-2">
          <div class="flex-grow-1">
            <div class="d-flex align-items-center gap-1 flex-wrap">
              <span class="small fw-semibold text-dark">{{ item.label }}</span>
              <span
                v-if="item.isOverridden"
                class="badge bg-info-subtle text-info-emphasis border border-info-subtle"
                style="font-size: 0.68rem"
              >
                已自訂
              </span>
              <span
                v-if="!item.included"
                class="badge bg-secondary-subtle text-secondary-emphasis"
                style="font-size: 0.68rem"
              >
                未計入
              </span>
            </div>
            <div class="text-secondary" style="font-size: 0.72rem">
              {{ item.formulaDescription }}
            </div>
          </div>

          <div class="d-flex align-items-center gap-1" style="width: 114px">
            <input
              v-if="item.key !== 'purchasePrice'"
              type="number"
              min="0"
              step="0.1"
              class="form-control form-control-sm text-end"
              :value="item.isOverridden ? costStore.globalOverrides[item.key] : item.defaultAmountWan"
              :disabled="!item.included"
              :aria-label="`${item.label}金額（萬元）`"
              @input="handleOverrideInput(item.key, $event)"
            />
            <span v-else class="fw-bold text-dark small ms-auto">
              {{ item.amountWan.toLocaleString() }}
            </span>
            <span class="small text-secondary">萬</span>
          </div>
        </div>

        <div v-if="item.isOverridden && item.key !== 'purchasePrice'" class="text-end mt-1">
          <button
            type="button"
            class="btn btn-link btn-sm p-0 text-decoration-none"
            style="font-size: 0.72rem"
            @click="costStore.resetGlobalOverride(item.key)"
          >
            還原預設（{{ item.defaultAmountWan }} 萬）
          </button>
        </div>
      </div>
    </div>

    <!-- 計算假設說明 -->
    <div class="border-top pt-2">
      <button
        type="button"
        class="btn btn-sm btn-link text-decoration-none px-0 d-inline-flex align-items-center gap-1"
        @click="showAssumptions = !showAssumptions"
      >
        <i class="bi" :class="showAssumptions ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        <span>查看成本計算假設（{{ breakdown.allAssumptions.length }} 項）</span>
      </button>

      <ul v-if="showAssumptions" class="small text-secondary mt-2 mb-0 ps-3">
        <li v-for="(line, idx) in breakdown.allAssumptions" :key="idx" class="mb-1">
          {{ line }}
        </li>
      </ul>
    </div>
  </aside>
</template>
