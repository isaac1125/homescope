<script setup lang="ts">
import { computed, ref } from 'vue';
import { MAX_FREE_TEXT_LENGTH } from '@homescope/shared';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';
import { defaultNaturalLanguageParser } from '@/services/mock-nl-parser';
import type { ParsedCriteriaProposal } from '@/services/nl-parser.interface';

const emit = defineEmits<{
  (e: 'parsed', proposal: ParsedCriteriaProposal): void;
}>();

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const isParsing = ref(false);
const showLog = ref(false);
const errors = computed(() => criteriaStore.validation.errors);

const exampleSentences = [
  '總預算 1600 萬含裝潢，板橋或中和三房電梯大樓，30 坪以上、屋齡 25 年內，不要頂樓、不要一樓、不要壁癌、不要漏水，到台北車站通勤 40 分鐘內',
  '預算 1500 萬、新莊或土城近捷運海山站，3+1 房要有電梯，不要豪華裝潢但水電管線要好，排除浮洲，不接受公寓四五樓',
];

function fillExample(sentence: string) {
  criteriaStore.criteria.freeTextInput = sentence;
  costStore.saveAllDrafts();
}

async function handleParse() {
  if (!criteriaStore.criteria.freeTextInput.trim()) return;
  if (errors.value['freeTextInput']) return;
  isParsing.value = true;
  try {
    const proposal = await defaultNaturalLanguageParser.parse(
      criteriaStore.criteria.freeTextInput,
    );
    emit('parsed', proposal);
  } finally {
    isParsing.value = false;
  }
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">E</span>
        <div>
          <h2 class="h6 fw-bold mb-0">自然語言自由輸入條件</h2>
          <p class="text-secondary small mb-0">
            用平常講話的方式描述需求，系統先解析成變更預覽供您逐項勾選確認，不會靜默覆蓋表單
          </p>
        </div>
      </div>
      <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">
        Phase 1 本地規則引擎
      </span>
    </div>

    <div class="mb-2">
      <div class="d-flex flex-wrap align-items-center gap-1 mb-2">
        <span class="small text-secondary me-1">範例句快速填入：</span>
        <button
          v-for="(sentence, idx) in exampleSentences"
          :key="idx"
          type="button"
          class="btn btn-sm btn-outline-primary rounded-pill"
          @click="fillExample(sentence)"
        >
          範例 {{ idx + 1 }}
        </button>
      </div>

      <textarea
        id="nl-free-text"
        v-model="criteriaStore.criteria.freeTextInput"
        rows="3"
        class="form-control"
        :class="{ 'is-invalid': Boolean(errors['freeTextInput']) }"
        placeholder="例：總預算 1600 萬含裝潢，板橋或中和三房電梯，不要頂樓、不要壁癌，通勤 40 分鐘內..."
        @input="costStore.saveAllDrafts()"
      ></textarea>
      <div v-if="errors['freeTextInput']" class="invalid-feedback">
        {{ errors['freeTextInput'] }}
      </div>

      <div class="d-flex justify-content-between align-items-center mt-2 flex-wrap gap-2">
        <span class="small text-secondary">
          {{ criteriaStore.criteria.freeTextInput.length }} / {{ MAX_FREE_TEXT_LENGTH }} 字
        </span>
        <button
          type="button"
          class="btn btn-primary btn-sm d-inline-flex align-items-center gap-1"
          :disabled="
            isParsing ||
            !criteriaStore.criteria.freeTextInput.trim() ||
            Boolean(errors['freeTextInput'])
          "
          @click="handleParse"
        >
          <i class="bi bi-magic"></i>
          <span>{{ isParsing ? '解析中...' : '解析為結構化條件（先預覽再套用）' }}</span>
        </button>
      </div>
    </div>

    <div v-if="criteriaStore.criteria.parsedFromTextLog.length > 0" class="mt-3 pt-2 border-top">
      <button
        type="button"
        class="btn btn-sm btn-link text-decoration-none px-0 d-inline-flex align-items-center gap-1"
        @click="showLog = !showLog"
      >
        <i class="bi" :class="showLog ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        <span>
          已套用之自然語言對應紀錄（{{ criteriaStore.criteria.parsedFromTextLog.length }} 筆）
        </span>
      </button>

      <div v-if="showLog" class="list-group list-group-flush mt-2 border rounded-3">
        <div
          v-for="item in criteriaStore.criteria.parsedFromTextLog"
          :key="item.id"
          class="list-group-item d-flex justify-content-between align-items-start gap-2 py-2"
        >
          <div class="small">
            <span
              class="badge me-1"
              :class="
                item.constraintType === 'hard'
                  ? 'bg-danger-subtle text-danger-emphasis'
                  : 'bg-primary-subtle text-primary-emphasis'
              "
            >
              {{ item.constraintType === 'hard' ? '硬性' : '偏好' }}
            </span>
            <strong class="text-dark">{{ item.label }}</strong>：{{ item.summary }}
            <div class="text-secondary" style="font-size: 0.78rem">
              原文片段：「{{ item.snippet }}」
            </div>
          </div>
          <button
            type="button"
            class="btn btn-sm btn-link text-secondary p-0"
            title="移除此筆紀錄"
            @click="criteriaStore.removeParsedLog(item.id)"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
