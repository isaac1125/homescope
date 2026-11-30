<script setup lang="ts">
import { computed, ref } from 'vue';
import PropertyPreviewCard from '@/features/results/PropertyPreviewCard.vue';
import PropertyCostDrawer from '@/features/results/PropertyCostDrawer.vue';
import { usePreviewStore } from '@/stores/preview.store';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useSearchStore } from '@/stores/search.store';
import { formatTaipeiDateTime } from '@/utils/datetime';

const previewStore = usePreviewStore();
const criteriaStore = useCriteriaStore();
const searchStore = useSearchStore();

const liveFilterMode = ref<'all' | 'passed' | 'excluded' | 'insufficient'>('all');
const mockFilterMode = ref<'all' | 'passed' | 'excluded'>('all');
const showStrategies = ref(false);

const displayedLiveEvaluations = computed(() => {
  if (liveFilterMode.value === 'passed') return searchStore.passedLiveEvaluations;
  if (liveFilterMode.value === 'excluded') return searchStore.excludedLiveEvaluations;
  if (liveFilterMode.value === 'insufficient') {
    return searchStore.insufficientDataLiveEvaluations;
  }
  return [
    ...searchStore.passedLiveEvaluations,
    ...searchStore.excludedLiveEvaluations,
  ];
});

const displayedMockEvaluations = computed(() => {
  if (mockFilterMode.value === 'passed') return previewStore.passedEvaluations;
  if (mockFilterMode.value === 'excluded') return previewStore.excludedEvaluations;
  return [
    ...previewStore.passedEvaluations,
    ...previewStore.excludedEvaluations,
  ];
});

const criteriaSummaryText = computed(() => {
  const c = criteriaStore.criteria;
  const topFloorText =
    c.propertySpec.floor.topFloorPolicy === 'exclude'
      ? '完全排除頂樓'
      : c.propertySpec.floor.topFloorPolicy === 'avoid'
        ? '不希望頂樓'
        : '可接受頂樓';
  const regionCount = c.location.districts.length || c.location.cities.length;
  return `總預算上限 ${c.budget.totalBudgetMaxWan.toLocaleString()} 萬・${c.conditionSpec.primaryGrade} 級屋況・${topFloorText}・鎖定 ${regionCount} 個區域`;
});

const searchedAtDisplay = computed(() =>
  formatTaipeiDateTime(searchStore.lastResponse?.searchedAt),
);

const completedAtDisplay = computed(() =>
  formatTaipeiDateTime(searchStore.lastResponse?.completedAt),
);

async function triggerLiveSearch() {
  if (!criteriaStore.validation.valid) return;
  await searchStore.executeLiveSearch();
}
</script>

<template>
  <div class="container-xl py-3 py-md-4 hs-main-container">
    <!-- 頂部條件摘要與主操作 -->
    <div class="hs-card p-3 p-md-4 mb-3">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h1 class="h5 fw-bold text-dark mb-1">房源搜尋結果與總成本檢核</h1>
          <p class="small text-secondary mb-0">{{ criteriaSummaryText }}</p>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          <RouterLink to="/" class="btn btn-light border text-dark btn-sm">
            <i class="bi bi-sliders2 me-1"></i>調整條件
          </RouterLink>
          <button
            type="button"
            class="btn btn-primary btn-sm fw-semibold"
            :disabled="searchStore.isSearching || !criteriaStore.validation.valid"
            @click="triggerLiveSearch"
          >
            <span
              v-if="searchStore.isSearching"
              class="spinner-border spinner-border-sm me-1"
              role="status"
              aria-hidden="true"
            ></span>
            <i v-else class="bi bi-search me-1"></i>
            {{ searchStore.lastResponse ? '重新搜尋公開房源' : '開始搜尋公開房源' }}
          </button>
        </div>
      </div>

      <!-- 明確區分「真實公開房源搜尋結果」與「Phase 1 邊界測試假資料」雙分頁 -->
      <div class="mt-3 pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
        <ul class="nav nav-pills gap-2" role="tablist" aria-label="資料來源切換">
          <li class="nav-item" role="presentation">
            <button
              type="button"
              role="tab"
              class="nav-link btn-sm py-1 px-3 d-flex align-items-center gap-1"
              :class="
                searchStore.activeTab === 'live'
                  ? 'active'
                  : 'bg-light text-secondary border'
              "
              :aria-selected="searchStore.activeTab === 'live'"
              @click="searchStore.setActiveTab('live')"
            >
              <i class="bi bi-globe2"></i>
              <span>真實公開房源搜尋結果</span>
              <span
                v-if="searchStore.lastResponse?.mode === 'live_gemini_grounding'"
                class="badge rounded-pill ms-1"
                :class="
                  searchStore.activeTab === 'live'
                    ? 'bg-white text-primary'
                    : 'bg-primary-subtle text-primary-emphasis'
                "
              >
                {{ searchStore.liveStats.mergedUniqueCount }}
              </span>
            </button>
          </li>

          <li class="nav-item" role="presentation">
            <button
              type="button"
              role="tab"
              class="nav-link btn-sm py-1 px-3 d-flex align-items-center gap-1"
              :class="
                searchStore.activeTab === 'mock'
                  ? 'active'
                  : 'bg-light text-secondary border'
              "
              :aria-selected="searchStore.activeTab === 'mock'"
              @click="searchStore.setActiveTab('mock')"
            >
              <i class="bi bi-flask"></i>
              <span>Phase 1 邊界測試假資料</span>
              <span
                class="badge rounded-pill ms-1"
                :class="
                  searchStore.activeTab === 'mock'
                    ? 'bg-white text-primary'
                    : 'bg-secondary-subtle text-secondary-emphasis'
                "
              >
                {{ previewStore.stats.totalCount }}
              </span>
            </button>
          </li>
        </ul>

        <span class="small text-secondary">
          兩者嚴格分開顯示，絕不將測試假資料混入真實搜尋結果
        </span>
      </div>
    </div>

    <!-- ==================== 分頁 1：真實公開房源搜尋結果 ==================== -->
    <section v-if="searchStore.activeTab === 'live'" aria-label="真實公開房源搜尋結果">
      <!-- 搜尋中狀態 -->
      <div v-if="searchStore.isSearching" class="hs-card p-4 mb-4 text-center">
        <div class="spinner-border text-primary mb-3" role="status">
          <span class="visually-hidden">搜尋中</span>
        </div>
        <h2 class="h6 fw-bold text-dark mb-1">正在執行多組台灣公開房源網路搜尋…</h2>
        <p class="small text-secondary mb-0">
          依序進行：拆解多組互補查詢策略 → Gemini Google Search 合法來源檢索 → 欄位標準化與缺值保護 → 跨平台去重與輕量刊登狀態查核
        </p>
      </div>

      <!-- 網路連線錯誤 -->
      <div
        v-else-if="searchStore.networkError"
        class="alert bg-danger-subtle text-danger-emphasis border border-danger-subtle p-3 mb-4"
        role="alert"
      >
        <div class="fw-bold mb-1">
          <i class="bi bi-wifi-off me-1"></i>搜尋服務連線失敗
        </div>
        <div class="small mb-2">{{ searchStore.networkError }}</div>
        <button
          type="button"
          class="btn btn-sm btn-danger"
          @click="triggerLiveSearch"
        >
          重試搜尋
        </button>
      </div>

      <!-- 尚未執行搜尋 -->
      <div
        v-else-if="!searchStore.lastResponse"
        class="hs-card p-4 p-md-5 text-center mb-4"
      >
        <div
          class="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary-emphasis mb-3"
          style="width: 48px; height: 48px"
        >
          <i class="bi bi-search fs-5"></i>
        </div>
        <h2 class="h6 fw-bold text-dark mb-2">準備開始搜尋台灣公開房源</h2>
        <p class="small text-secondary mx-auto mb-3" style="max-width: 560px">
          系統會將您的結構化條件拆分為多組互補查詢，透過 Gemini + Google Search Grounding 檢索 591、永慶、信義、樂屋網、好房網等公開頁面，嚴格保留可驗證網址並標示缺值與刊登狀態。
        </p>
        <div class="d-flex flex-wrap justify-content-center gap-2">
          <button
            type="button"
            class="btn btn-primary btn-sm px-3 fw-semibold"
            :disabled="!criteriaStore.validation.valid"
            @click="triggerLiveSearch"
          >
            <i class="bi bi-search me-1"></i>開始搜尋公開房源
          </button>
          <button
            type="button"
            class="btn btn-light border text-dark btn-sm"
            @click="searchStore.setActiveTab('mock')"
          >
            先看 Phase 1 邊界測試假資料
          </button>
        </div>
      </div>

      <!-- 情境 A：尚未設定 GEMINI_API_KEY（誠實回報 demo_no_key，絕不假裝即時結果） -->
      <template v-else-if="searchStore.lastResponse.mode === 'demo_no_key'">
        <div class="hs-card p-3 p-md-4 mb-3 border-warning-subtle">
          <div class="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-2">
            <div class="d-flex align-items-center gap-2">
              <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">
                <i class="bi bi-key-fill me-1"></i>尚未設定 GEMINI_API_KEY
              </span>
              <span class="small text-secondary">
                查詢時間：{{ searchedAtDisplay }}
              </span>
            </div>
          </div>

          <h2 class="h6 fw-bold text-dark mb-2">
            目前為未設定金鑰狀態，尚未執行即時網路房源搜尋
          </h2>
          <p class="small text-secondary mb-3">
            {{ searchStore.lastResponse.notice }}
          </p>

          <div class="p-3 rounded-3 bg-light border small mb-3">
            <div class="fw-semibold text-dark mb-2">
              <i class="bi bi-shield-lock text-primary me-1"></i>安全設定 GEMINI_API_KEY 步驟（零成本、絕不暴露前端）
            </div>
            <ol class="mb-0 ps-3 text-secondary d-flex flex-column gap-1">
              <li>前往 Google AI Studio 免費建立一組 Gemini API Key（支援 Free Tier + Grounding with Google Search）。</li>
              <li>在 Cursor 的 App Secrets 設定頁填入 <code>GEMINI_API_KEY</code>（切勿貼在聊天室或寫進程式碼）。</li>
              <li>儲存後重新發佈或於本機伺服器設定環境變數 <code>GEMINI_API_KEY</code>，再點擊「重新搜尋公開房源」即可檢索真實房源。</li>
            </ol>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-sm btn-primary"
              @click="searchStore.setActiveTab('mock')"
            >
              <i class="bi bi-flask me-1"></i>切換檢視 Phase 1 邊界測試假資料
            </button>
            <button
              type="button"
              class="btn btn-sm btn-light border text-dark"
              @click="showStrategies = !showStrategies"
            >
              {{ showStrategies ? '收合' : '檢視' }}已規劃之多組搜尋策略（{{ searchStore.lastResponse.strategies.length }} 組）
            </button>
          </div>

          <!-- 可收合檢視系統已規劃的多組查詢策略 -->
          <div v-if="showStrategies" class="mt-3 pt-3 border-top">
            <div class="small fw-semibold text-dark mb-2">
              系統依目前條件拆解之互補查詢策略（共 {{ searchStore.lastResponse.strategies.length }} 組）
            </div>
            <div class="d-flex flex-column gap-2">
              <div
                v-for="(st, idx) in searchStore.lastResponse.strategies"
                :key="st.id"
                class="p-2 p-md-3 rounded-3 bg-light border small"
              >
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-1 mb-1">
                  <strong class="text-dark">策略 {{ idx + 1 }}：{{ st.label }}</strong>
                  <span class="text-secondary" style="font-size: 0.75rem">
                    平台：{{ st.targetPlatforms.join('、') }}
                  </span>
                </div>
                <div class="font-monospace text-primary-emphasis bg-white border rounded-2 px-2 py-1 mb-1 text-break" style="font-size: 0.76rem">
                  {{ st.query }}
                </div>
                <div class="text-secondary" style="font-size: 0.78rem">{{ st.rationale }}</div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 情境 B：API 回報錯誤（429 額度上限／逾時／條件錯誤） -->
      <template v-else-if="searchStore.lastResponse.mode === 'error'">
        <div
          class="alert bg-danger-subtle text-danger-emphasis border border-danger-subtle p-3 mb-4"
          role="alert"
        >
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
            <div class="fw-bold">
              <i class="bi bi-exclamation-octagon-fill me-1"></i>公開房源搜尋暫時無法完成
            </div>
            <span class="small">時間：{{ searchedAtDisplay }}</span>
          </div>
          <p class="small mb-2">{{ searchStore.lastResponse.notice }}</p>
          <button
            type="button"
            class="btn btn-sm btn-danger"
            @click="triggerLiveSearch"
          >
            重新嘗試搜尋
          </button>
        </div>
      </template>

      <!-- 情境 C：真實公開房源搜尋結果（live_gemini_grounding） -->
      <template v-else>
        <!-- 搜尋時間與可收合策略列 -->
        <div class="hs-card p-3 mb-3">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small">
            <div class="d-flex flex-wrap align-items-center gap-2 text-secondary">
              <span>
                <i class="bi bi-clock text-primary me-1"></i>
                搜尋時間：<strong class="text-dark">{{ searchedAtDisplay }}</strong>
              </span>
              <span>· 完成取得：{{ completedAtDisplay }}</span>
              <span
                v-if="searchStore.lastResponse.cached"
                class="badge bg-info-subtle text-info-emphasis border border-info-subtle"
              >
                命中短時快取（節省免費額度）
              </span>
            </div>

            <button
              type="button"
              class="btn btn-sm btn-light border text-secondary"
              @click="showStrategies = !showStrategies"
            >
              <i class="bi bi-diagram-3 me-1"></i>
              {{ showStrategies ? '收合' : '檢視' }}實際執行之搜尋策略（{{ searchStore.lastResponse.strategies.length }} 組）
            </button>
          </div>

          <div v-if="showStrategies" class="mt-3 pt-3 border-top">
            <div class="d-flex flex-column gap-2">
              <div
                v-for="(st, idx) in searchStore.lastResponse.strategies"
                :key="st.id"
                class="p-2 p-md-3 rounded-3 bg-light border small"
              >
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-1 mb-1">
                  <strong class="text-dark">策略 {{ idx + 1 }}：{{ st.label }}</strong>
                  <span class="text-secondary" style="font-size: 0.75rem">
                    平台：{{ st.targetPlatforms.join('、') }}
                  </span>
                </div>
                <div class="font-monospace text-primary-emphasis bg-white border rounded-2 px-2 py-1 mb-1 text-break" style="font-size: 0.76rem">
                  {{ st.query }}
                </div>
                <div class="text-secondary" style="font-size: 0.78rem">{{ st.rationale }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 總覽統計卡（搜尋總數、符合硬性條件、超預算、資料不足、疑似重複） -->
        <div class="row g-2 g-md-3 mb-3">
          <div class="col-6 col-md-4 col-lg">
            <div class="hs-card p-3 h-100">
              <div class="small text-secondary">搜尋總數（去重後）</div>
              <div class="fs-4 fw-bold text-dark">
                {{ searchStore.liveStats.mergedUniqueCount }} 筆
              </div>
              <div class="text-secondary" style="font-size: 0.72rem">
                原始候選 {{ searchStore.liveStats.totalRawCandidates }} 筆
                <span v-if="searchStore.liveStats.filteredUnverifiedUrlCount > 0">
                  · 過濾未驗證網址 {{ searchStore.liveStats.filteredUnverifiedUrlCount }} 筆
                </span>
              </div>
            </div>
          </div>

          <div class="col-6 col-md-4 col-lg">
            <div class="hs-card p-3 h-100">
              <div class="small text-secondary">符合硬性條件</div>
              <div class="fs-4 fw-bold text-success">
                {{ searchStore.liveStats.passedHardFilterCount }} 筆
              </div>
            </div>
          </div>

          <div class="col-6 col-md-4 col-lg">
            <div class="hs-card p-3 h-100">
              <div class="small text-secondary">超預算（保守總成本）</div>
              <div class="fs-4 fw-bold text-danger">
                {{ searchStore.liveStats.overBudgetCount }} 筆
              </div>
            </div>
          </div>

          <div class="col-6 col-md-6 col-lg">
            <div class="hs-card p-3 h-100">
              <div class="small text-secondary">資料不足待確認</div>
              <div class="fs-4 fw-bold text-warning-emphasis">
                {{ searchStore.liveStats.insufficientDataCount }} 筆
              </div>
            </div>
          </div>

          <div class="col-12 col-md-6 col-lg">
            <div class="hs-card p-3 h-100">
              <div class="small text-secondary">疑似重複（未武斷合併）</div>
              <div class="fs-4 fw-bold text-dark">
                {{ searchStore.liveStats.suspectedDuplicateCount }} 筆
              </div>
            </div>
          </div>
        </div>

        <!-- 刊登狀態摘要列 -->
        <div class="hs-card px-3 py-2 mb-3 small d-flex flex-wrap align-items-center gap-2">
          <span class="fw-semibold text-dark">刊登狀態摘要：</span>
          <span class="badge bg-success-subtle text-success-emphasis border border-success-subtle">
            已確認刊登中 {{ searchStore.liveStats.listingStatusSummary.activeConfirmed }}
          </span>
          <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">
            搜尋可見未確認 {{ searchStore.liveStats.listingStatusSummary.searchVisibleUnverified }}
          </span>
          <span class="badge bg-danger-subtle text-danger-emphasis border border-danger-subtle">
            連結失效 {{ searchStore.liveStats.listingStatusSummary.linkBroken }}
          </span>
          <span class="badge bg-danger-subtle text-danger-emphasis border border-danger-subtle">
            已下架 {{ searchStore.liveStats.listingStatusSummary.delisted }}
          </span>
          <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">
            狀態未知 {{ searchStore.liveStats.listingStatusSummary.unknown }}
          </span>
        </div>

        <!-- 誠實說明（查無足夠物件／全數未通過硬性條件／部分策略受限） -->
        <div
          v-if="searchStore.lastResponse.notice"
          class="alert bg-warning-subtle text-warning-emphasis border border-warning-subtle p-3 small mb-3"
        >
          <i class="bi bi-info-circle-fill me-1"></i>
          {{ searchStore.lastResponse.notice }}
        </div>

        <!-- 結果篩選列 -->
        <div
          v-if="searchStore.liveEvaluations.length > 0"
          class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3"
        >
          <div class="btn-group btn-group-sm" role="group" aria-label="真實搜尋結果篩選">
            <button
              type="button"
              class="btn"
              :class="liveFilterMode === 'all' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
              @click="liveFilterMode = 'all'"
            >
              全部（{{ searchStore.liveStats.mergedUniqueCount }}）
            </button>
            <button
              type="button"
              class="btn"
              :class="liveFilterMode === 'passed' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
              @click="liveFilterMode = 'passed'"
            >
              符合硬性條件（{{ searchStore.liveStats.passedHardFilterCount }}）
            </button>
            <button
              type="button"
              class="btn"
              :class="liveFilterMode === 'excluded' ? 'btn-danger' : 'btn-outline-secondary bg-white'"
              @click="liveFilterMode = 'excluded'"
            >
              硬性淘汰（{{ searchStore.liveStats.excludedHardFilterCount }}）
            </button>
            <button
              type="button"
              class="btn"
              :class="liveFilterMode === 'insufficient' ? 'btn-warning' : 'btn-outline-secondary bg-white'"
              @click="liveFilterMode = 'insufficient'"
            >
              資料不足（{{ searchStore.liveStats.insufficientDataCount }}）
            </button>
          </div>

          <span class="small text-secondary">
            點擊卡片的「微調此件成本」可即時覆寫單件修繕或稅費
          </span>
        </div>

        <div
          v-if="displayedLiveEvaluations.length === 0 && searchStore.liveEvaluations.length > 0"
          class="hs-card p-4 text-center small text-secondary mb-3"
        >
          此篩選分類目前無物件，系統嚴守硬性條件不放寬標準湊數。
        </div>

        <PropertyPreviewCard
          v-for="ev in displayedLiveEvaluations"
          :key="ev.property.propertyId"
          :evaluation="ev"
          @customize-cost="previewStore.openPropertyCostDrawer"
        />
      </template>
    </section>

    <!-- ==================== 分頁 2：Phase 1 邊界測試假資料 ==================== -->
    <section v-else aria-label="Phase 1 邊界測試假資料">
      <div class="alert bg-info-subtle text-info-emphasis border border-info-subtle py-2 px-3 small mb-3">
        <i class="bi bi-flask me-1"></i>
        以下 7 筆為 <strong>Phase 1 邊界測試假資料</strong>（涵蓋頂樓排除、超預算、樓層缺值、實價不足與多平台價差），僅供驗證總成本與硬性過濾引擎，非真實公開房源。
      </div>

      <!-- 統計總覽卡 -->
      <div class="row g-2 g-md-3 mb-4">
        <div class="col-6 col-md-3">
          <div class="hs-card p-3 h-100">
            <div class="small text-secondary">測試案例總數</div>
            <div class="fs-4 fw-bold text-dark">{{ previewStore.stats.totalCount }} 筆</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hs-card p-3 h-100">
            <div class="small text-secondary">通過硬性條件</div>
            <div class="fs-4 fw-bold text-success">{{ previewStore.stats.passedCount }} 筆</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hs-card p-3 h-100">
            <div class="small text-secondary">硬性淘汰（含超預算）</div>
            <div class="fs-4 fw-bold text-danger">{{ previewStore.stats.excludedCount }} 筆</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="hs-card p-3 h-100">
            <div class="small text-secondary">資料缺值待確認</div>
            <div class="fs-4 fw-bold text-warning-emphasis">{{ previewStore.stats.uncertainCount }} 筆</div>
          </div>
        </div>
      </div>

      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="btn-group btn-group-sm" role="group">
          <button
            type="button"
            class="btn"
            :class="mockFilterMode === 'all' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
            @click="mockFilterMode = 'all'"
          >
            全部（{{ previewStore.stats.totalCount }}）
          </button>
          <button
            type="button"
            class="btn"
            :class="mockFilterMode === 'passed' ? 'btn-primary' : 'btn-outline-secondary bg-white'"
            @click="mockFilterMode = 'passed'"
          >
            僅看通過（{{ previewStore.stats.passedCount }}）
          </button>
          <button
            type="button"
            class="btn"
            :class="mockFilterMode === 'excluded' ? 'btn-danger' : 'btn-outline-secondary bg-white'"
            @click="mockFilterMode = 'excluded'"
          >
            僅看淘汰（{{ previewStore.stats.excludedCount }}）
          </button>
        </div>

        <span class="small text-secondary">
          點擊任一卡片的「微調此件成本」可針對單一物件客製覆寫稅費或修繕費
        </span>
      </div>

      <PropertyPreviewCard
        v-for="ev in displayedMockEvaluations"
        :key="ev.property.propertyId"
        :evaluation="ev"
        @customize-cost="previewStore.openPropertyCostDrawer"
      />
    </section>

    <PropertyCostDrawer />
  </div>
</template>
