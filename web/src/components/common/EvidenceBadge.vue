<script setup lang="ts">
import { computed } from 'vue';
import { EVIDENCE_TYPE_META, type EvidenceType } from '@homescope/shared';

const props = defineProps<{
  type: EvidenceType;
}>();

const badgeClass = computed(() => {
  switch (props.type) {
    case 'documented':
      return 'bg-primary-subtle text-primary-emphasis border-primary-subtle';
    case 'photo_observable':
      return 'bg-info-subtle text-info-emphasis border-info-subtle';
    case 'agent_claim':
      return 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
    case 'unverified':
    default:
      return 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle';
  }
});

const meta = computed(() => EVIDENCE_TYPE_META[props.type]);
</script>

<template>
  <span
    class="badge border fw-medium"
    :class="badgeClass"
    :title="meta.description"
  >
    {{ meta.label }}
  </span>
</template>
