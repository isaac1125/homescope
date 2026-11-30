<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    value: string | number | boolean | null | undefined;
    suffix?: string;
    emptyText?: string;
    trueText?: string;
    falseText?: string;
  }>(),
  {
    suffix: '',
    emptyText: '未提供',
    trueText: '有',
    falseText: '無',
  },
);

const isMissing = computed(
  () =>
    props.value === null ||
    props.value === undefined ||
    (typeof props.value === 'string' && props.value.trim() === ''),
);

const displayText = computed(() => {
  if (isMissing.value) return props.emptyText;
  if (typeof props.value === 'boolean') {
    return props.value ? props.trueText : props.falseText;
  }
  return `${props.value}${props.suffix}`;
});
</script>

<template>
  <span v-if="!isMissing" class="text-dark fw-medium">{{ displayText }}</span>
  <span
    v-else
    class="badge bg-secondary-subtle text-secondary-emphasis fw-normal border border-secondary-subtle"
  >
    {{ emptyText }}
  </span>
</template>
