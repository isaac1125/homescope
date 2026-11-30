<script setup lang="ts">
import { ref, watch } from 'vue';
import type {
  ParsedCriteriaProposal,
  ParsedFieldProposal,
} from '@/services/nl-parser.interface';

const props = defineProps<{
  proposal: ParsedCriteriaProposal | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (
    e: 'confirm',
    payload: {
      selected: ParsedFieldProposal[];
      includeUnrecognized: boolean;
    },
  ): void;
}>();

const selectedIds = ref<string[]>([]);
const includeUnrecognized = ref(true);

watch(
  () => props.proposal,
  (next) => {
    if (next) {
      selectedIds.value = next.matches.map((m) => m.id);
      includeUnrecognized.value = next.unrecognizedNotes.length > 0;
    } else {
      selectedIds.value = [];
    }
  },
  { immediate: true },
);

function toggleSelection(id: string) {
  const idx = selectedIds.value.indexOf(id);
  if (idx >= 0) selectedIds.value.splice(idx, 1);
  else selectedIds.value.push(id);
}

function handleConfirm() {
  if (!props.proposal) return;
  const selected = props.proposal.matches.filter((m) =>
    selectedIds.value.includes(m.id),
  );
  emit('confirm', {
    selected,
    includeUnrecognized: includeUnrecognized.value,
  });
}
</script>

<template>
  <div v-if="proposal">
    <div class="modal-backdrop fade show" style="z-index: 1050"></div>
    <div
      class="modal fade show d-block"
      tabindex="-1"
      style="z-index: 1055"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nl-confirm-modal-title"
    >
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header bg-white border-bottom">
            <div>
              <h3 id="nl-confirm-modal-title" class="modal-title h6 fw-bold mb-0">
                確認自然語言解析結果
              </h3>
              <p class="small text-secondary mb-0">
                請勾選要套用至條件表單的項目；未勾選項目將維持原設定
              </p>
            </div>
            <button type="button" class="btn-close" aria-label="關閉" @click="emit('close')"></button>
          </div>

          <div class="modal-body bg-light bg-opacity-50">
            <div class="alert alert-light border small mb-3">
              <div class="fw-semibold text-secondary mb-1">原始輸入內容</div>
              <div class="text-dark">{{ proposal.rawText }}</div>
            </div>

            <div v-if="proposal.matches.length === 0" class="alert alert-warning small">
              目前本地規則引擎未能辨識出結構化條件，請嘗試加上預算（如「1600萬」）、行政區（如「板橋」）、房型（如「三房」）或樓層條件（如「不要頂樓」）。
            </div>

            <div v-else class="list-group mb-3">
              <label
                v-for="item in proposal.matches"
                :key="item.id"
                class="list-group-item list-group-item-action d-flex align-items-start gap-2 bg-white"
              >
                <input
                  class="form-check-input mt-1"
                  type="checkbox"
                  :checked="selectedIds.includes(item.id)"
                  @change="toggleSelection(item.id)"
                />
                <div class="flex-grow-1 small">
                  <div class="d-flex align-items-center flex-wrap gap-1 mb-1">
                    <span class="fw-bold text-dark">{{ item.label }}</span>
                    <span
                      class="badge"
                      :class="
                        item.constraintType === 'hard'
                          ? 'bg-danger-subtle text-danger-emphasis'
                          : 'bg-primary-subtle text-primary-emphasis'
                      "
                    >
                      {{ item.constraintType === 'hard' ? '硬性條件' : '偏好條件' }}
                    </span>
                    <span class="badge bg-light text-secondary border">
                      原文：「{{ item.snippet }}」
                    </span>
                  </div>
                  <div class="text-primary-emphasis">{{ item.summary }}</div>
                </div>
              </label>
            </div>

            <div
              v-if="proposal.unrecognizedNotes.length > 0"
              class="p-3 rounded-3 bg-white border"
            >
              <div class="form-check mb-1">
                <input
                  id="include-unrecognized-notes"
                  v-model="includeUnrecognized"
                  class="form-check-input"
                  type="checkbox"
                />
                <label class="form-check-label small fw-semibold" for="include-unrecognized-notes">
                  將以下未結構化片段保留至「D. 屋況補充條件」（避免遺漏需求）
                </label>
              </div>
              <ul class="small text-secondary mb-0 ps-4">
                <li v-for="(note, idx) in proposal.unrecognizedNotes" :key="idx">
                  {{ note }}
                </li>
              </ul>
            </div>
          </div>

          <div class="modal-footer bg-white border-top d-flex justify-content-between">
            <span class="small text-secondary">
              已選擇 {{ selectedIds.length }} / {{ proposal.matches.length }} 項變更
            </span>
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="emit('close')">
                取消
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                :disabled="selectedIds.length === 0 && !includeUnrecognized"
                @click="handleConfirm"
              >
                確認套用至表單
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
