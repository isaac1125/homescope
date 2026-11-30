<script setup lang="ts">
import { useRoute } from 'vue-router';

const route = useRoute();

const items = [
  { to: '/', label: '條件與試算', icon: 'bi-sliders2' },
  { to: '/results', label: '搜尋結果', icon: 'bi-houses' },
  { to: '/saved', label: '收藏比較', icon: 'bi-bookmark-heart' },
  { to: '/report', label: 'AI 報告', icon: 'bi-file-earmark-text' },
];
</script>

<template>
  <nav class="hs-mobile-bottom-nav fixed-bottom d-lg-none py-1">
    <div class="container-fluid">
      <div class="row g-0 text-center">
        <div v-for="item in items" :key="item.to" class="col-3">
          <RouterLink
            :to="item.to"
            class="d-flex flex-column align-items-center justify-content-center py-1 text-decoration-none rounded-2"
            :class="
              route.path === item.to
                ? 'text-primary fw-semibold bg-primary-subtle'
                : 'text-secondary'
            "
          >
            <i class="bi fs-5 lh-1 mb-1" :class="item.icon"></i>
            <span style="font-size: 0.72rem">{{ item.label }}</span>
          </RouterLink>
        </div>
      </div>
    </div>
  </nav>
</template>
