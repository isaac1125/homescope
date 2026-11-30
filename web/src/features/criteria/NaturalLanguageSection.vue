<script setup lang="ts">
import { computed, ref } from 'vue';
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
    <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge"><i class="bi bi-stars"></i></span>
        <h2 class="h6 fw-bold mb-0">一句話描述條件</h2>
      </div>
      <div class="d-flex gap-1">
        <button
          v-for="(sentence, idx) in exampleSentences"
          :key="idx"
          type="button"
          class="btn btn-sm btn-light border text-secondary rounded-pill py-0 px-2"
          style="font-size: 0.78rem"
          @click="fillExample(sentence)"
        >
          範例 {{ idx + 1 }}
        </button>
      </div>
    </div>

    <textarea
      id="nl-free-text"
      v-model="criteriaStore.criteria.freeTextInput"
      rows="2"
      class="form-control form-control-sm"
      :class="{ 'is-invalid': Boolean(errors['freeTextInput']) }"
      placeholder="例：預算 1600 萬含裝潢，板橋或中和三房電梯，不要頂樓..."
      @input="costStore.saveAllDrafts()"
    ></textarea>
    <div v-if="errors['freeTextInput']" class="invalid-feedback">
      {{ errors['freeTextInput'] }}
    </div>

    <div class="d-flex justify-content-between align-items-center mt-2 gap-2">
      <button
        v-if="criteriaStore.criteria.parsedFromTextLog.length > 0"
        type="button"
        class="btn btn-sm btn-link text-secondary text-decoration-none p-0"
        @click="showLog = !showLog"
      >
        已套用 {{ criteriaStore.criteria.parsedFromTextLog.length }} 項
        <i class="bi ms-1" :class="showLog ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
      </button>
      <span v-else class="small text-secondary">解析後先預覽再套用</span>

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
        <span>{{ isParsing ? '解析中...' : '解析條件' }}</span>
      </button>
    </div>

    <div v-if="showLog && criteriaStore.criteria.parsedFromTextLog.length > 0" class="list-group list-group-flush mt-2 border rounded-3">
      <div
        v-for="item in criteriaStore.criteria.parsedFromTextLog"
        :key="item.id"
        class="list-group-item d-flex justify-content-between align-items-center gap-2 py-2 small"
      >
        <span>
          <strong class="text-dark">{{ item.label }}</strong>：{{ item.summary }}
        </span>
        <button
          type="button"
          class="btn btn-sm btn-link text-secondary p-0"
          aria-label="移除紀錄"
          @click="criteriaStore.removeParsedLog(item.id)"
        >
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
    </div>
  </section>
</template>
