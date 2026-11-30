<script setup lang="ts">
import { computed } from 'vue';
import type { OverridableCostItemKey } from '@homescope/shared';
import BudgetAlertBadge from '@/components/common/BudgetAlertBadge.vue';
import { usePreviewStore } from '@/stores/preview.store';
import { useCostStore } from '@/stores/cost.store';

const previewStore = usePreviewStore();
const costStore = useCostStore();

const evaluation = computed(() => previewStore.selectedEvaluation);
const conservativeBreakdown = computed(
  () => evaluation.value?.scenarios.conservative.breakdown ?? null,
);

function onOverrideChange(key: OverridableCostItemKey, event: Event) {
  if (!evaluation.value) return;
  const raw = (event.target as HTMLInputElement).value;
  const pid = evaluation.value.property.propertyId;
  if (raw.trim() === '') {
    costStore.setPropertyOverride(pid, key, null);
    return;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    costStore.setPropertyOverride(pid, key, num);
  }
}

function resetThisProperty() {
  if (!evaluation.value) return;
  costStore.resetPropertyOverrides(evaluation.value.property.propertyId);
}
</script>

<template>
  <div v-if="evaluation && conservativeBreakdown">
    <div
      class="offcanvas-backdrop fade show"
      style="z-index: 1040"
      @click="previewStore.closePropertyCostDrawer()"
    ></div>
    <div
      class="offcanvas offcanvas-end show bg-white"
      tabindex="-1"
      style="visibility: visible; width: min(460px, 100vw); z-index: 1045"
      aria-labelledby="property-cost-drawer-title"
    >
      <div class="offcanvas-header border-bottom">
        <div>
          <h3 id="property-cost-drawer-title" class="offcanvas-title h6 fw-bold mb-0">
            單件總成本微調試算
          </h3>
          <div class="small text-secondary">{{ evaluation.property.canonicalTitle }}</div>
        </div>
        <button
          type="button"
          class="btn-close"
          aria-label="關閉"
          @click="previewStore.closePropertyCostDrawer()"
        ></button>
      </div>

      <div class="offcanvas-body">
        <div class="p-3 rounded-3 border mb-3" style="background-color: #f0f9ff; border-color: #bae6fd !important">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-secondary">保守情境總成本</span>
            <BudgetAlertBadge
              :level="evaluation.primaryAlertLevel"
              :usage-ratio="evaluation.primaryBudgetUsageRatio"
              compact
            />
          </div>
          <div class="fs-4 fw-bold text-dark">
            {{ conservativeBreakdown.totalCostWan.toLocaleString() }} 萬元
          </div>
          <div class="small text-secondary">
            房屋稅費 {{ conservativeBreakdown.houseSubtotalWan }} 萬 ＋ 修繕
            {{ conservativeBreakdown.renovationSubtotalWan }} 萬 ＋ 其他
            {{ conservativeBreakdown.otherSubtotalWan }} 萬
          </div>
        </div>

        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="small fw-semibold text-dark">客製調整此物件成本（單位：萬元）</span>
          <button
            type="button"
            class="btn btn-sm btn-link text-decoration-none p-0"
            @click="resetThisProperty"
          >
            還原此件覆寫
          </button>
        </div>

        <div class="d-flex flex-column gap-2">
          <div
            v-for="item in conservativeBreakdown.items.filter((i) => i.key !== 'purchasePrice')"
            :key="item.key"
            class="d-flex align-items-center justify-content-between gap-2 p-2 rounded-2 border"
            :class="{ 'opacity-50': !item.included }"
          >
            <div class="small">
              <div class="fw-semibold text-dark">{{ item.label }}</div>
              <div class="text-secondary" style="font-size: 0.72rem">
                預設 {{ item.defaultAmountWan }} 萬
              </div>
            </div>
            <div class="d-flex align-items-center gap-1" style="width: 112px">
              <input
                type="number"
                min="0"
                step="0.1"
                class="form-control form-control-sm text-end"
                :value="item.amountWan"
                :disabled="!item.included"
                @input="onOverrideChange(item.key as OverridableCostItemKey, $event)"
              />
              <span class="small text-secondary">萬</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
