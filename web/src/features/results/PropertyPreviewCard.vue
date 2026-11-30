<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  LISTING_STATUS_LABELS,
  type ListingStatus,
  type PropertyEvaluationResult,
} from '@homescope/shared';
import BudgetAlertBadge from '@/components/common/BudgetAlertBadge.vue';
import EvidenceBadge from '@/components/common/EvidenceBadge.vue';
import FieldValue from '@/components/common/FieldValue.vue';
import ScenarioCompareCard from '@/features/cost/ScenarioCompareCard.vue';
import { formatTaipeiDateTime } from '@/utils/datetime';

const props = defineProps<{
  evaluation: PropertyEvaluationResult;
}>();

const emit = defineEmits<{
  (e: 'customize-cost', propertyId: string): void;
}>();

const showDetails = ref(false);
const property = computed(() => props.evaluation.property);

const buildingTypeLabel = computed(() => {
  switch (property.value.buildingType) {
    case 'elevator_building':
      return '電梯大樓';
    case 'mansion':
      return '華廈';
    case 'apartment':
      return '公寓';
    case 'townhouse':
      return '透天';
    default:
      return null;
  }
});

const askingPriceDisplay = computed(() => {
  const { min, max, hasDiscrepancy } = property.value.askingPriceWan;
  if (min === null || max === null) {
    return '未提供';
  }
  if (hasDiscrepancy) {
    return `${min.toLocaleString()}–${max.toLocaleString()} 萬（多平台價差）`;
  }
  return `${min.toLocaleString()} 萬`;
});

function listingStatusBadgeClass(status: ListingStatus): string {
  switch (status) {
    case 'active_confirmed':
      return 'bg-success-subtle text-success-emphasis border-success-subtle';
    case 'search_visible_unverified':
    case 'listed_in_search_unverified':
      return 'bg-info-subtle text-info-emphasis border-info-subtle';
    case 'delisted':
    case 'link_broken':
    case 'page_invalid':
      return 'bg-danger-subtle text-danger-emphasis border-danger-subtle';
    default:
      return 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
  }
}

const fetchedAtDisplay = computed(() =>
  formatTaipeiDateTime(property.value.lastFetchedAt),
);

const canCustomizeCost = computed(
  () => props.evaluation.scenarios.conservative.breakdown !== null,
);
</script>

<template>
  <article
    class="hs-card p-3 p-md-4 mb-3"
    :class="!evaluation.hardFilter.passed ? 'border-danger-subtle' : ''"
  >
    <!-- 頂部標籤列 -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
      <div class="d-flex flex-wrap align-items-center gap-1">
        <span
          v-if="property.isMockFixture"
          class="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle"
        >
          {{ property.fixtureScenarioTag }}
        </span>
        <span
          v-else
          class="badge bg-primary-subtle text-primary-emphasis border border-primary-subtle"
        >
          {{ property.sourcesSummary[0]?.platformLabel ?? '公開房源' }}
        </span>
        <span
          class="badge border"
          :class="listingStatusBadgeClass(property.listingStatus)"
        >
          {{ LISTING_STATUS_LABELS[property.listingStatus] }}
        </span>
        <span
          v-if="property.dedupeStatus === 'merged_multi_source'"
          class="badge bg-primary-subtle text-primary-emphasis border border-primary-subtle"
        >
          {{ property.sourcesSummary.length }} 平台合併
        </span>
        <span
          v-if="property.dedupeStatus === 'suspected_duplicate'"
          class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle"
        >
          <i class="bi bi-layers me-1"></i>疑似重複刊登
        </span>
      </div>

      <BudgetAlertBadge
        :level="evaluation.primaryAlertLevel"
        :usage-ratio="evaluation.primaryBudgetUsageRatio"
      />
    </div>

    <!-- 標題與開價 -->
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
      <div>
        <h3 class="h6 fw-bold text-dark mb-1">{{ property.canonicalTitle }}</h3>
        <div class="small text-secondary d-flex flex-wrap align-items-center gap-2">
          <span>
            <i class="bi bi-geo-alt text-primary me-1"></i>
            <FieldValue :value="property.city" />
            <FieldValue :value="property.district" />
            <span v-if="property.addressText">・{{ property.addressText }}</span>
            <span v-else-if="property.district" class="ms-1 text-secondary">（地址僅揭露行政區）</span>
          </span>
          <span v-if="!property.isMockFixture" class="text-secondary">
            · 取得時間：{{ fetchedAtDisplay }}
          </span>
        </div>
      </div>

      <div class="text-md-end">
        <div class="small text-secondary">刊登開價（非成交價）</div>
        <div class="fw-bold text-dark">{{ askingPriceDisplay }}</div>
      </div>
    </div>

    <!-- 硬性條件淘汰警告 -->
    <div
      v-if="!evaluation.hardFilter.passed"
      class="alert bg-danger-subtle text-danger-emphasis border border-danger-subtle py-2 px-3 small mb-3"
    >
      <div class="fw-bold mb-1">
        <i class="bi bi-shield-x me-1"></i>未通過硬性條件（依法則不列入推薦）
      </div>
      <ul class="mb-0 ps-3">
        <li v-for="(reason, idx) in evaluation.hardFilter.failedReasons" :key="idx">
          {{ reason }}
        </li>
      </ul>
    </div>

    <!-- 缺值待確認警告（不臆測頂樓/電梯） -->
    <div
      v-if="evaluation.hardFilter.uncertainChecks.length > 0"
      class="alert bg-warning-subtle text-warning-emphasis border border-warning-subtle py-2 px-3 small mb-3"
    >
      <div class="fw-bold mb-1">
        <i class="bi bi-question-circle-fill me-1"></i>關鍵資料缺失・待現場或向房仲確認
      </div>
      <ul class="mb-0 ps-3">
        <li v-for="check in evaluation.hardFilter.uncertainChecks" :key="check.rule">
          {{ check.reason }}
        </li>
      </ul>
    </div>

    <!-- 疑似重複提醒 -->
    <div
      v-if="property.suspectedDuplicateNote"
      class="alert alert-light border border-warning-subtle py-2 px-3 small mb-3"
    >
      <strong class="text-warning-emphasis">疑似重複提醒：</strong>
      {{ property.suspectedDuplicateNote }}
    </div>

    <!-- 關鍵規格（缺值統一顯示「未提供」） -->
    <div class="row g-2 mb-3 small">
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">格局</div>
          <FieldValue :value="property.layout.rawText" />
        </div>
      </div>
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">總坪／主建物</div>
          <div>
            <FieldValue :value="property.area.totalPing" suffix="坪" />
            <span class="text-secondary mx-1">/</span>
            <FieldValue :value="property.area.mainBuildingPing" suffix="坪" />
          </div>
        </div>
      </div>
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">樓層</div>
          <FieldValue :value="property.floor.rawText" />
        </div>
      </div>
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">屋齡／類型</div>
          <div>
            <FieldValue :value="property.buildingAgeYears" suffix="年" />
            <span class="text-secondary mx-1">·</span>
            <FieldValue :value="buildingTypeLabel" />
          </div>
        </div>
      </div>
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">電梯／車位</div>
          <div>
            <FieldValue :value="property.hasElevator" true-text="有電梯" false-text="無電梯" />
            <span class="text-secondary mx-1">·</span>
            <FieldValue :value="property.parking.rawText" />
          </div>
        </div>
      </div>
      <div class="col-6 col-sm-4 col-md-2">
        <div class="p-2 rounded-2 bg-light border h-100">
          <div class="text-secondary" style="font-size: 0.72rem">
            {{ property.isMockFixture ? '通勤估算' : '刊登／更新日' }}
          </div>
          <div>
            <FieldValue
              v-if="property.isMockFixture"
              :value="property.commuteSummary.estimatedMinutes"
              suffix="分"
            />
            <FieldValue v-else :value="property.publishedAt" />
          </div>
        </div>
      </div>
    </div>

    <!-- 三情境總成本比較 -->
    <div class="mb-3">
      <ScenarioCompareCard :scenarios="evaluation.scenarios" />
    </div>

    <!-- 裝潢評估、風險摘要與展開細節 -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top">
      <div class="small">
        <span class="fw-semibold text-dark">屋況與裝潢：</span>
        <span class="text-secondary">{{ property.decorationAssessment.label }}</span>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-sm btn-outline-primary"
          :disabled="!canCustomizeCost"
          :title="canCustomizeCost ? '針對此物件覆寫修繕與稅費' : '來源未提供開價，無法微調總成本'"
          @click="emit('customize-cost', property.propertyId)"
        >
          <i class="bi bi-sliders me-1"></i>微調此件成本
        </button>
        <button
          type="button"
          class="btn btn-sm btn-light border text-secondary"
          @click="showDetails = !showDetails"
        >
          {{ showDetails ? '收合證據與來源' : '檢視證據分級與來源' }}
        </button>
      </div>
    </div>

    <div v-if="showDetails" class="mt-3 pt-3 border-top small">
      <div class="row g-3">
        <div class="col-12 col-md-6">
          <div class="fw-semibold text-dark mb-2">裝潢與屋況證據分級（不將廣告等同驗屋）</div>
          <ul class="list-unstyled mb-2 d-flex flex-column gap-2">
            <li
              v-for="(ev, idx) in property.decorationAssessment.evidences"
              :key="idx"
              class="d-flex align-items-start gap-2"
            >
              <EvidenceBadge :type="ev.evidenceType" />
              <span class="text-secondary">{{ ev.text }}</span>
            </li>
          </ul>

          <div v-if="property.transportationRaw" class="mt-2 p-2 rounded-2 bg-light border">
            <span class="fw-semibold text-dark">交通資訊（來源原文）：</span>
            <span class="text-secondary">{{ property.transportationRaw }}</span>
          </div>

          <div class="fw-semibold text-dark mt-3 mb-1">屋況與交易風險清單</div>
          <div v-if="property.risks.length === 0" class="text-secondary">
            目前公開資料未載明異常風險（仍須現場看屋查證漏水、管線與產權）。
          </div>
          <ul v-else class="list-unstyled mb-0 d-flex flex-column gap-2">
            <li
              v-for="(risk, idx) in property.risks"
              :key="idx"
              class="p-2 rounded-2 bg-light border"
            >
              <div class="d-flex align-items-center gap-1 mb-1">
                <EvidenceBadge :type="risk.evidenceType" />
                <strong class="text-dark">{{ risk.title }}</strong>
              </div>
              <div class="text-secondary">{{ risk.detail }}</div>
            </li>
          </ul>
        </div>

        <div class="col-12 col-md-6">
          <div class="fw-semibold text-dark mb-2">
            原始刊登來源（共 {{ property.sourcesSummary.length }} 筆）
          </div>
          <div class="list-group mb-3">
            <div
              v-for="src in property.sourcesSummary"
              :key="src.sourceId"
              class="list-group-item d-flex justify-content-between align-items-start gap-2"
            >
              <div class="min-w-0">
                <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                  <span class="fw-semibold text-dark">{{ src.platformLabel }}</span>
                  <span
                    class="badge border"
                    style="font-size: 0.68rem"
                    :class="listingStatusBadgeClass(src.sourceListingStatus)"
                  >
                    {{ LISTING_STATUS_LABELS[src.sourceListingStatus] }}
                  </span>
                </div>
                <div class="text-secondary text-break" style="font-size: 0.78rem">
                  {{ src.originalTitle }}
                </div>
                <div class="text-secondary mt-1" style="font-size: 0.72rem">
                  開價：{{ src.askingPriceWan ? `${src.askingPriceWan.toLocaleString()} 萬` : '未提供' }}
                  · 取得：{{ formatTaipeiDateTime(src.fetchedAt) }}
                </div>
                <div
                  v-if="src.statusReason"
                  class="text-secondary mt-1"
                  style="font-size: 0.7rem"
                >
                  狀態說明：{{ src.statusReason }}
                </div>
              </div>
              <a
                :href="src.originalUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-sm btn-outline-secondary text-nowrap"
              >
                來源連結 <i class="bi bi-box-arrow-up-right ms-1"></i>
              </a>
            </div>
          </div>

          <div class="fw-semibold text-dark mb-1">建議看屋查證問題</div>
          <ul class="text-secondary ps-3 mb-0">
            <li v-for="(q, idx) in property.questionsToVerify" :key="idx">{{ q }}</li>
          </ul>
        </div>
      </div>
    </div>
  </article>
</template>
