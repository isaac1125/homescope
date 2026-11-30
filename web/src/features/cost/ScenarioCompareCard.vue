<script setup lang="ts">
import type { ThreeScenariosResult } from '@homescope/shared';
import BudgetAlertBadge from '@/components/common/BudgetAlertBadge.vue';

defineProps<{
  scenarios: ThreeScenariosResult;
}>();
</script>

<template>
  <div class="row g-2">
    <div
      v-for="scenario in [scenarios.conservative, scenarios.reasonable, scenarios.aggressive]"
      :key="scenario.key"
      class="col-12 col-md-4"
    >
      <div
        class="p-2 p-md-3 rounded-3 border h-100 d-flex flex-column justify-content-between"
        :class="
          scenario.key === scenarios.primaryScenarioKey
            ? 'border-primary-subtle'
            : 'bg-light bg-opacity-50'
        "
        :style="scenario.key === scenarios.primaryScenarioKey ? 'background-color: #f0f9ff' : ''"
      >
        <div>
          <div class="d-flex align-items-center justify-content-between gap-1 mb-1">
            <span class="small fw-bold text-dark">{{ scenario.shortLabel }}</span>
            <span
              v-if="scenario.key === scenarios.primaryScenarioKey"
              class="badge bg-primary-subtle text-primary-emphasis"
              style="font-size: 0.68rem"
            >
              主檢核基準
            </span>
          </div>

          <template v-if="scenario.isCalculable && scenario.totalCostWan !== null">
            <div class="fs-6 fw-bold text-dark">
              總成本 {{ scenario.totalCostWan.toLocaleString() }} 萬
            </div>
            <div class="small text-secondary mb-2" style="font-size: 0.78rem">
              預估成交 {{ scenario.estimatedPurchasePriceWan?.toLocaleString() }} 萬
            </div>
            <BudgetAlertBadge
              v-if="scenario.alertLevel"
              :level="scenario.alertLevel"
              :usage-ratio="scenario.budgetUsageRatio"
              compact
            />
          </template>

          <template v-else>
            <div class="p-2 rounded-2 bg-warning-subtle text-warning-emphasis small mt-1" style="font-size: 0.78rem">
              <i class="bi bi-info-circle-fill me-1"></i>
              <strong>無法估算</strong>
              <div class="mt-1">{{ scenario.uncalculableReason }}</div>
            </div>
          </template>
        </div>

        <div class="text-secondary mt-2 pt-2 border-top" style="font-size: 0.72rem">
          {{ scenario.assumptions[0] }}
        </div>
      </div>
    </div>
  </div>
</template>
