<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { usePreviewStore } from '@/stores/preview.store';
import { useSearchStore } from '@/stores/search.store';

const route = useRoute();
const previewStore = usePreviewStore();
const searchStore = useSearchStore();

const navItems = computed(() => [
  { to: '/', label: '條件與試算', icon: 'bi-sliders2' },
  {
    to: '/results',
    label: '房源搜尋結果',
    icon: 'bi-houses',
    badge:
      searchStore.lastResponse?.mode === 'live_gemini_grounding'
        ? `${searchStore.liveStats.passedHardFilterCount}/${searchStore.liveStats.mergedUniqueCount}`
        : `${previewStore.stats.passedCount}/${previewStore.stats.totalCount}`,
  },
  { to: '/saved', label: '比較與收藏', icon: 'bi-bookmark-heart' },
  { to: '/report', label: 'AI 報告', icon: 'bi-file-earmark-text' },
]);
</script>

<template>
  <nav class="navbar navbar-expand-lg navbar-light bg-white border-bottom sticky-top">
    <div class="container-xl">
      <RouterLink class="navbar-brand d-flex align-items-center gap-2 fw-bold text-dark" to="/">
        <span
          class="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary-emphasis"
          style="width: 32px; height: 32px"
        >
          <i class="bi bi-house-check-fill"></i>
        </span>
        <span>HomeScope</span>
      </RouterLink>

      <div class="d-none d-lg-flex align-items-center gap-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="nav-link px-3 py-2 rounded-3 d-flex align-items-center gap-1 text-nowrap small"
          :class="
            route.path === item.to
              ? 'bg-primary-subtle text-primary-emphasis fw-semibold'
              : 'text-secondary'
          "
        >
          <i class="bi" :class="item.icon"></i>
          <span>{{ item.label }}</span>
          <span
            v-if="item.badge"
            class="badge rounded-pill bg-white text-primary border border-primary-subtle ms-1"
          >
            {{ item.badge }}
          </span>
        </RouterLink>
      </div>
    </div>
  </nav>
</template>
