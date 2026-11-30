<script setup lang="ts">
import { computed, ref } from 'vue';
import type {
  BuildingType,
  FloorBand,
  LayoutOption,
  RequirementLevel,
} from '@homescope/shared';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const showAdvanced = ref(false);
const spec = computed(() => criteriaStore.criteria.propertySpec);
const errors = computed(() => criteriaStore.validation.errors);

const layoutOptions: Array<{ value: LayoutOption; label: string }> = [
  { value: 'studio', label: '套房' },
  { value: '1room', label: '1 房' },
  { value: '2room', label: '2 房' },
  { value: '3room', label: '3 房' },
  { value: '4plus', label: '4 房以上' },
];

const buildingTypeOptions: Array<{ value: BuildingType; label: string }> = [
  { value: 'elevator_building', label: '電梯大樓' },
  { value: 'mansion', label: '華廈' },
  { value: 'apartment', label: '公寓' },
  { value: 'townhouse', label: '透天' },
];

const floorBandOptions: Array<{ value: FloorBand; label: string }> = [
  { value: 'low', label: '低樓層（2–4F）' },
  { value: 'mid', label: '中樓層（5–9F）' },
  { value: 'high', label: '高樓層（10F+）' },
];

const reqLevels: Array<{ value: RequirementLevel; label: string }> = [
  { value: 'required', label: '必要' },
  { value: 'preferred', label: '優先' },
  { value: 'optional', label: '非必要' },
];

function save() {
  costStore.saveAllDrafts();
}

function toggleLayout(val: LayoutOption) {
  const idx = spec.value.layouts.indexOf(val);
  if (idx >= 0) spec.value.layouts.splice(idx, 1);
  else spec.value.layouts.push(val);
  save();
}

function toggleBuildingType(val: BuildingType) {
  const idx = spec.value.buildingTypes.indexOf(val);
  if (idx >= 0) spec.value.buildingTypes.splice(idx, 1);
  else spec.value.buildingTypes.push(val);
  save();
}

function toggleFloorBand(val: FloorBand) {
  const idx = spec.value.floor.preferredBands.indexOf(val);
  if (idx >= 0) spec.value.floor.preferredBands.splice(idx, 1);
  else spec.value.floor.preferredBands.push(val);
  save();
}

function onElevatorPolicyChange() {
  if (spec.value.floor.elevatorPolicy === 'required') {
    spec.value.floor.acceptWalkupApartment = false;
    spec.value.floor.acceptFourthFifthWalkup = false;
  }
  save();
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">C</span>
        <div>
          <h2 class="h6 fw-bold mb-0">房屋與樓層條件</h2>
          <p class="text-secondary small mb-0">明確區分硬性排除（如完全排除頂樓、必要電梯）與一般偏好</p>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small d-block">房型（可複選）</label>
        <div class="d-flex flex-wrap gap-1">
          <button
            v-for="opt in layoutOptions"
            :key="opt.value"
            type="button"
            class="btn btn-sm"
            :class="
              spec.layouts.includes(opt.value)
                ? 'btn-primary'
                : 'btn-light border text-secondary'
            "
            @click="toggleLayout(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small d-block">房屋類型（可複選）</label>
        <div class="d-flex flex-wrap gap-1">
          <button
            v-for="opt in buildingTypeOptions"
            :key="opt.value"
            type="button"
            class="btn btn-sm"
            :class="
              spec.buildingTypes.includes(opt.value)
                ? 'btn-primary'
                : 'btn-light border text-secondary'
            "
            @click="toggleBuildingType(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="col-6 col-md-4">
        <label class="form-label fw-semibold small" for="min-ping-input">最低總坪數</label>
        <div class="input-group input-group-sm">
          <input
            id="min-ping-input"
            v-model.number="spec.minTotalPing"
            type="number"
            min="1"
            step="1"
            class="form-control"
            :class="{ 'is-invalid': Boolean(errors['propertySpec.minTotalPing']) }"
            @input="save"
          />
          <span class="input-group-text">坪</span>
          <div v-if="errors['propertySpec.minTotalPing']" class="invalid-feedback">
            {{ errors['propertySpec.minTotalPing'] }}
          </div>
        </div>
      </div>

      <div class="col-6 col-md-4">
        <label class="form-label fw-semibold small" for="max-ping-input">最高總坪數</label>
        <div class="input-group input-group-sm">
          <input
            id="max-ping-input"
            v-model.number="spec.maxTotalPing"
            type="number"
            min="1"
            step="1"
            class="form-control"
            :class="{ 'is-invalid': Boolean(errors['propertySpec.maxTotalPing']) }"
            @input="save"
          />
          <span class="input-group-text">坪</span>
          <div v-if="errors['propertySpec.maxTotalPing']" class="invalid-feedback">
            {{ errors['propertySpec.maxTotalPing'] }}
          </div>
        </div>
      </div>

      <div class="col-12 col-md-4">
        <label class="form-label fw-semibold small" for="max-age-input">屋齡上限</label>
        <div class="input-group input-group-sm">
          <input
            id="max-age-input"
            v-model.number="spec.maxBuildingAge"
            type="number"
            min="0"
            max="80"
            class="form-control"
            :class="{ 'is-invalid': Boolean(errors['propertySpec.maxBuildingAge']) }"
            @input="save"
          />
          <span class="input-group-text">年內</span>
          <div v-if="errors['propertySpec.maxBuildingAge']" class="invalid-feedback">
            {{ errors['propertySpec.maxBuildingAge'] }}
          </div>
        </div>
      </div>

      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small" for="elevator-select">
          電梯需求
          <span
            v-if="spec.floor.elevatorPolicy === 'required'"
            class="badge bg-primary-subtle text-primary-emphasis ms-1"
          >
            硬性條件
          </span>
        </label>
        <select
          id="elevator-select"
          v-model="spec.floor.elevatorPolicy"
          class="form-select form-select-sm"
          @change="onElevatorPolicyChange"
        >
          <option value="required">必要（無電梯物件將硬性排除）</option>
          <option value="preferred">優先（有電梯加分）</option>
          <option value="optional">非必要</option>
        </select>
        <div v-if="spec.floor.elevatorPolicy === 'required'" class="form-text text-primary">
          已啟用必要電梯，無電梯公寓與四、五樓物件將被自動排除。
        </div>
      </div>

      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small" for="topfloor-select">
          頂樓接受度
          <span
            v-if="spec.floor.topFloorPolicy === 'exclude'"
            class="badge bg-danger-subtle text-danger-emphasis ms-1"
          >
            硬性排除
          </span>
        </label>
        <select
          id="topfloor-select"
          v-model="spec.floor.topFloorPolicy"
          class="form-select form-select-sm"
          @change="save"
        >
          <option value="exclude">完全排除頂樓（硬性過濾，絕不推薦頂樓）</option>
          <option value="avoid">不希望頂樓（僅於評分扣分）</option>
          <option value="acceptable">可接受頂樓</option>
        </select>
        <div class="form-text">
          若房源未揭露樓層，系統會標註「未提供（待確認）」而不會臆測為頂樓。
        </div>
      </div>
    </div>

    <div class="mt-3">
      <button
        type="button"
        class="btn btn-sm btn-link text-decoration-none px-0 d-inline-flex align-items-center gap-1"
        @click="showAdvanced = !showAdvanced"
      >
        <i class="bi" :class="showAdvanced ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        <span>{{ showAdvanced ? '收合進階房屋與樓層條件' : '展開進階設定（車位、陽台、採光、一樓與公寓四五樓）' }}</span>
      </button>

      <div v-if="showAdvanced" class="mt-2 p-3 rounded-3 bg-light border">
        <div class="row g-3">
          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold">車位</label>
            <select v-model="spec.parkingRequired" class="form-select form-select-sm" @change="save">
              <option v-for="l in reqLevels" :key="l.value" :value="l.value">{{ l.label }}</option>
            </select>
          </div>
          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold">陽台</label>
            <select v-model="spec.balconyRequired" class="form-select form-select-sm" @change="save">
              <option v-for="l in reqLevels" :key="l.value" :value="l.value">{{ l.label }}</option>
            </select>
          </div>
          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold">邊間</label>
            <select v-model="spec.cornerUnitRequired" class="form-select form-select-sm" @change="save">
              <option v-for="l in reqLevels" :key="l.value" :value="l.value">{{ l.label }}</option>
            </select>
          </div>
          <div class="col-6 col-md-3">
            <label class="form-label small fw-semibold">前後採光</label>
            <select
              v-model="spec.dualAspectLightingRequired"
              class="form-select form-select-sm"
              @change="save"
            >
              <option v-for="l in reqLevels" :key="l.value" :value="l.value">{{ l.label }}</option>
            </select>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold d-block">偏好樓層區間</label>
            <div class="d-flex flex-wrap gap-1">
              <button
                v-for="b in floorBandOptions"
                :key="b.value"
                type="button"
                class="btn btn-sm"
                :class="
                  spec.floor.preferredBands.includes(b.value)
                    ? 'bg-primary-subtle text-primary-emphasis border-primary-subtle fw-semibold'
                    : 'btn-white bg-white border text-secondary'
                "
                @click="toggleFloorBand(b.value)"
              >
                {{ b.label }}
              </button>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold">一樓接受度</label>
            <select
              v-model="spec.floor.groundFloorPolicy"
              class="form-select form-select-sm"
              @change="save"
            >
              <option value="exclude">排除一樓</option>
              <option value="acceptable">可接受一樓</option>
            </select>
          </div>

          <div class="col-12 d-flex flex-wrap gap-3">
            <div class="form-check form-switch">
              <input
                id="switch-3plus1"
                v-model="spec.acceptThreePlusOne"
                class="form-check-input"
                type="checkbox"
                @change="save"
              />
              <label class="form-check-label small" for="switch-3plus1">接受 3+1 房彈性隔間</label>
            </div>
            <div class="form-check form-switch">
              <input
                id="switch-walkup-45"
                v-model="spec.floor.acceptFourthFifthWalkup"
                class="form-check-input"
                type="checkbox"
                :disabled="spec.floor.elevatorPolicy === 'required'"
                @change="save"
              />
              <label class="form-check-label small" for="switch-walkup-45">
                接受無電梯公寓四、五樓
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
