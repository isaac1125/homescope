<script setup lang="ts">
defineProps<{
  title: string;
  phaseLabel: string;
  description: string;
}>();
</script>

<template>
  <div class="container-xl py-4 hs-main-container">
    <div class="hs-card p-4 p-md-5 text-center mx-auto" style="max-width: 640px">
      <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle mb-3">
        {{ phaseLabel }} 規劃功能
      </span>
      <h1 class="h4 fw-bold text-dark mb-2">{{ title }}</h1>
      <p class="text-secondary small mb-4">{{ description }}</p>
      <RouterLink to="/" class="btn btn-primary btn-sm">
        <i class="bi bi-arrow-left me-1"></i>返回 Phase 1 條件設定與總成本試算
      </RouterLink>
    </div>
  </div>
</template>
