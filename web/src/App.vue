<script setup lang="ts">
import AppNavbar from '@/components/layout/AppNavbar.vue';
import MobileBottomNav from '@/components/layout/MobileBottomNav.vue';
</script>

<template>
  <div class="min-vh-100 d-flex flex-column">
    <AppNavbar />
    <main class="flex-grow-1">
      <RouterView />
    </main>
    <footer class="bg-white border-top py-3 mt-4 d-none d-lg-block">
      <div class="container-xl d-flex justify-content-between align-items-center small text-secondary">
        <span>HomeScope｜AI 自住購屋研究所（Phase 2：合法公開房源搜尋、總成本試算與刊登查核）</span>
        <span>所有試算皆列出假設，開價不等於實際成交價</span>
      </div>
    </footer>
    <MobileBottomNav />
  </div>
</template>
