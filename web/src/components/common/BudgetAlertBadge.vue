<script setup lang="ts">
import { computed } from 'vue';
import type { BudgetAlertLevel } from '@homescope/shared';

const props = withDefaults(
  defineProps<{
    level: BudgetAlertLevel | null;
    usageRatio?: number | null;
    compact?: boolean;
  }>(),
  {
    usageRatio: null,
    compact: false,
  },
);

const meta = computed(() => {
  if (props.level === null) {
    return {
      label: props.compact ? '缺開價' : '開價未提供・無法試算',
      cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle',
      icon: 'bi-question-circle-fill',
    };
  }
  switch (props.level) {
    case 'green':
      return {
        label: props.compact ? '綠燈' : '綠燈・預算充裕',
        cls: 'bg-success-subtle text-success-emphasis border-success-subtle',
        icon: 'bi-check-circle-fill',
      };
    case 'yellow':
      return {
        label: props.compact ? '黃燈' : '黃燈・預算適中',
        cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle',
        icon: 'bi-exclamation-circle-fill',
      };
    case 'red':
      return {
        label: props.compact ? '紅燈' : '紅燈・貼近上限',
        cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle',
        icon: 'bi-exclamation-triangle-fill',
      };
    case 'over_budget':
    default:
      return {
        label: props.compact ? '超預算' : '超出預算・不可推薦',
        cls: 'bg-danger text-white border-danger',
        icon: 'bi-x-octagon-fill',
      };
  }
});

const percentText = computed(() => {
  if (
    props.level === null ||
    props.usageRatio === null ||
    !Number.isFinite(props.usageRatio)
  ) {
    return null;
  }
  return `${(props.usageRatio * 100).toFixed(1)}%`;
});
</script>

<template>
  <span class="badge border d-inline-flex align-items-center gap-1 fw-semibold" :class="meta.cls">
    <i class="bi" :class="meta.icon"></i>
    <span>{{ meta.label }}</span>
    <span v-if="percentText" class="ms-1 opacity-75">({{ percentText }})</span>
  </span>
</template>
