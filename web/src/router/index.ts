import { createRouter, createWebHistory } from 'vue-router';
import CriteriaPlannerView from '@/views/CriteriaPlannerView.vue';
import SearchResultsView from '@/views/SearchResultsView.vue';
import PhasePlaceholderView from '@/views/PhasePlaceholderView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'criteria-planner',
      component: CriteriaPlannerView,
    },
    {
      path: '/results',
      name: 'search-results',
      component: SearchResultsView,
    },
    {
      path: '/saved',
      name: 'saved-and-tracking',
      component: PhasePlaceholderView,
      props: {
        title: '比較表、收藏與看屋進度追蹤',
        phaseLabel: 'Phase 4–5',
        description:
          '將於 Phase 4–5 整合多物件並排比較表、Firebase Auth 帳號同步、收藏管理、看屋筆記與開價變動追蹤功能。',
      },
    },
    {
      path: '/report',
      name: 'ai-report',
      component: PhasePlaceholderView,
      props: {
        title: 'AI 自住購屋研究報告',
        phaseLabel: 'Phase 4',
        description:
          '將於 Phase 4 串接真實搜尋與 AI 分析管線，產出 6 大章節結構化報告（含條件摘要、總覽、推薦分組、比較表、地圖摘要與下一步看屋建議）。',
      },
    },
  ],
  scrollBehavior() {
    return { top: 0 };
  },
});
