<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const showAdvanced = ref(false);
const budget = computed(() => criteriaStore.criteria.budget);
const errors = computed(() => criteriaStore.validation.errors);

const advancedSummary = computed(() => {
  const items: string[] = [];
  if (budget.value.includeRenovation) items.push('含裝修');
  if (budget.value.includeFurnitureAppliances) items.push('家具');
  if (budget.value.includeEmergencyReserve) items.push('預備金');
  items.push(budget.value.useLoan ? `貸 ${budget.value.loanRatioPercent}%` : '現金');
  return items.join('・');
});

function onFieldChange() {
  costStore.saveAllDrafts();
}

function togglePriceMode(mode: 'auto' | 'manual') {
  budget.value.purchasePriceMode = mode;
  if (mode === 'manual' && budget.value.purchasePriceMaxWan <= 0) {
    budget.value.purchasePriceMaxWan = costStore.recommendedPurchasePriceMaxWan;
  }
  onFieldChange();
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">A</span>
        <h2 class="h6 fw-bold mb-0">總購屋預算</h2>
      </div>
      <span class="small text-secondary">含稅費、修繕與預備金</span>
    </div>

    <div class="row g-3">
      <div class="col-12 col-sm-6">
        <label for="total-budget-input" class="form-label fw-semibold small">
          總預算上限 <span class="text-danger">*</span>
        </label>
        <div class="input-group">
          <input
            id="total-budget-input"
            v-model.number="budget.totalBudgetMaxWan"
            type="number"
            min="100"
            step="50"
            class="form-control fw-semibold"
            :class="{ 'is-invalid': Boolean(errors['budget.totalBudgetMaxWan']) }"
            @input="onFieldChange"
          />
          <span class="input-group-text bg-light text-secondary">萬元</span>
          <div v-if="errors['budget.totalBudgetMaxWan']" class="invalid-feedback">
            {{ errors['budget.totalBudgetMaxWan'] }}
          </div>
        </div>
      </div>

      <div class="col-12 col-sm-6">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <label for="purchase-price-input" class="form-label fw-semibold small mb-0">
            建議成交價上限
          </label>
          <div class="btn-group btn-group-sm" role="group" aria-label="成交價上限模式">
            <button
              type="button"
              class="btn"
              :class="
                budget.purchasePriceMode === 'auto'
                  ? 'btn-primary'
                  : 'btn-outline-secondary'
              "
              @click="togglePriceMode('auto')"
            >
              自動反推
            </button>
            <button
              type="button"
              class="btn"
              :class="
                budget.purchasePriceMode === 'manual'
                  ? 'btn-primary'
                  : 'btn-outline-secondary'
              "
              @click="togglePriceMode('manual')"
            >
              手動
            </button>
          </div>
        </div>

        <div v-if="budget.purchasePriceMode === 'auto'" class="input-group">
          <input
            id="purchase-price-input"
            type="text"
            class="form-control bg-light text-primary fw-bold"
            :value="costStore.recommendedPurchasePriceMaxWan.toLocaleString()"
            readonly
          />
          <span class="input-group-text bg-light text-secondary">萬元</span>
        </div>
        <div v-else class="input-group">
          <input
            id="purchase-price-input"
            v-model.number="budget.purchasePriceMaxWan"
            type="number"
            min="0"
            step="10"
            class="form-control"
            :class="{ 'is-invalid': Boolean(errors['budget.purchasePriceMaxWan']) }"
            @input="onFieldChange"
          />
          <span class="input-group-text bg-light text-secondary">萬元</span>
          <div v-if="errors['budget.purchasePriceMaxWan']" class="invalid-feedback">
            {{ errors['budget.purchasePriceMaxWan'] }}
          </div>
        </div>
      </div>
    </div>

    <div class="mt-3 pt-3 border-top">
      <button
        type="button"
        class="hs-collapse-trigger"
        :aria-expanded="showAdvanced"
        @click="showAdvanced = !showAdvanced"
      >
        <span class="small fw-semibold text-dark text-nowrap">預算細項與貸款</span>
        <span class="d-inline-flex align-items-center gap-2 small text-secondary">
          <span class="text-truncate" style="max-width: 190px">{{ advancedSummary }}</span>
          <i class="bi" :class="showAdvanced ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        </span>
      </button>

      <div v-if="showAdvanced" class="mt-3 p-3 rounded-3 bg-light border">
        <div class="row g-2 mb-3">
          <div class="col-6 col-md-3">
            <div class="form-check form-switch">
              <input
                id="switch-renovation"
                v-model="budget.includeRenovation"
                class="form-check-input"
                type="checkbox"
                @change="onFieldChange"
              />
              <label class="form-check-label small" for="switch-renovation">含裝修修繕</label>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="form-check form-switch">
              <input
                id="switch-furniture"
                v-model="budget.includeFurnitureAppliances"
                class="form-check-input"
                type="checkbox"
                @change="onFieldChange"
              />
              <label class="form-check-label small" for="switch-furniture">含家具家電</label>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="form-check form-switch">
              <input
                id="switch-reserve"
                v-model="budget.includeEmergencyReserve"
                class="form-check-input"
                type="checkbox"
                @change="onFieldChange"
              />
              <label class="form-check-label small" for="switch-reserve">含緊急預備金</label>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="form-check form-switch">
              <input
                id="switch-loan"
                v-model="budget.useLoan"
                class="form-check-input"
                type="checkbox"
                @change="onFieldChange"
              />
              <label class="form-check-label small" for="switch-loan">使用房貸</label>
            </div>
          </div>
        </div>

        <div class="row g-3">
          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold" for="down-payment-input">自備款</label>
            <div class="input-group input-group-sm">
              <input
                id="down-payment-input"
                v-model.number="budget.downPaymentWan"
                type="number"
                min="0"
                step="10"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['budget.downPaymentWan']) }"
                :disabled="!budget.useLoan"
                @input="onFieldChange"
              />
              <span class="input-group-text">萬</span>
              <div v-if="errors['budget.downPaymentWan']" class="invalid-feedback">
                {{ errors['budget.downPaymentWan'] }}
              </div>
            </div>
          </div>

          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold" for="loan-ratio-input">貸款成數</label>
            <div class="input-group input-group-sm">
              <input
                id="loan-ratio-input"
                v-model.number="budget.loanRatioPercent"
                type="number"
                min="10"
                max="90"
                step="5"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['budget.loanRatioPercent']) }"
                :disabled="!budget.useLoan"
                @input="onFieldChange"
              />
              <span class="input-group-text">%</span>
              <div v-if="errors['budget.loanRatioPercent']" class="invalid-feedback">
                {{ errors['budget.loanRatioPercent'] }}
              </div>
            </div>
          </div>

          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold" for="loan-years-input">年限</label>
            <div class="input-group input-group-sm">
              <input
                id="loan-years-input"
                v-model.number="budget.loanYears"
                type="number"
                min="5"
                max="40"
                step="5"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['budget.loanYears']) }"
                :disabled="!budget.useLoan"
                @input="onFieldChange"
              />
              <span class="input-group-text">年</span>
              <div v-if="errors['budget.loanYears']" class="invalid-feedback">
                {{ errors['budget.loanYears'] }}
              </div>
            </div>
          </div>

          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold" for="loan-rate-input">利率</label>
            <div class="input-group input-group-sm">
              <input
                id="loan-rate-input"
                v-model.number="budget.loanInterestRatePercent"
                type="number"
                min="0.5"
                max="10"
                step="0.05"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['budget.loanInterestRatePercent']) }"
                :disabled="!budget.useLoan"
                @input="onFieldChange"
              />
              <span class="input-group-text">%</span>
              <div v-if="errors['budget.loanInterestRatePercent']" class="invalid-feedback">
                {{ errors['budget.loanInterestRatePercent'] }}
              </div>
            </div>
          </div>

          <div class="col-12">
            <div class="form-check form-switch mb-0">
              <input
                id="switch-loan-interest"
                v-model="budget.includeLoanInterest"
                class="form-check-input"
                type="checkbox"
                :disabled="!budget.useLoan"
                @change="onFieldChange"
              />
              <label class="form-check-label small" for="switch-loan-interest">
                將 {{ budget.loanYears }} 年期房貸總利息計入總預算檢核
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
