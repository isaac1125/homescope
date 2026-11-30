<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { usePreviewStore } from '@/stores/preview.store';

const route = useRoute();
const previewStore = usePreviewStore();

const navItems = computed(() => [
  { to: '/', label: '條件與總成本試算', icon: 'bi-sliders2' },
  {
    to: '/results',
    label: '試算預覽清單',
    icon: 'bi-houses',
    badge: `${previewStore.stats.passedCount}/${previewStore.stats.totalCount}`,
  },
  { to: '/saved', label: '比較與收藏', icon: 'bi-bookmark-heart', soon: true },
  { to: '/report', label: 'AI 報告', icon: 'bi-file-earmark-text', soon: true },
]);
</script>

<template>
  <nav class="navbar navbar-expand-lg navbar-light bg-white border-bottom sticky-top">
    <div class="container-xl">
      <RouterLink class="navbar-brand d-flex align-items-center gap-2 fw-bold text-dark" to="/">
        <span
          class="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary-emphasis"
          style="width: 34px; height: 34px"
        >
          <i class="bi bi-house-check-fill"></i>
        </span>
        <span>HomeScope</span>
        <span class="badge bg-info-subtle text-info-emphasis fw-medium d-none d-sm-inline-block">
          Phase 1
        </span>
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
          <span
            v-if="item.soon"
            class="badge rounded-pill bg-light text-secondary border ms-1"
            style="font-size: 0.68rem"
          >
            後續
          </span>
        </RouterLink>
      </div>

      <div class="d-flex align-items-center gap-2">
        <span class="badge bg-light text-secondary border fw-normal d-none d-md-inline-flex align-items-center gap-1">
          <i class="bi bi-shield-check text-primary"></i>
          零成本自住研究模式
        </span>
      </div>
    </div>
  </nav>
</template>
