<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CommuteMode } from '@homescope/shared';
import {
  buildDistrictKey,
  countSelectedDistrictsByCity,
  getDistrictsForCity,
  POPULAR_CITIES,
  resolveSelectedRegions,
  TAIWAN_REGIONS,
} from '@/data/taiwan-regions';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const location = computed(() => criteriaStore.criteria.location);
const errors = computed(() => criteriaStore.validation.errors);

const selectedRegions = computed(() =>
  resolveSelectedRegions(location.value.cities, location.value.districts),
);

const selectedKeySet = computed(
  () => new Set(selectedRegions.value.map((item) => item.key)),
);

const countsByCity = computed(() =>
  countSelectedDistrictsByCity(location.value.cities, location.value.districts),
);

const activeCity = ref<string>(
  selectedRegions.value[0]?.city ?? location.value.cities[0] ?? '新北市',
);
const showMoreCities = ref(false);
const showAdvanced = ref(false);
const landmarkInput = ref('');
const excludedInput = ref('');

watch(
  () => selectedRegions.value,
  (next) => {
    if (next.length > 0 && !TAIWAN_REGIONS.some((r) => r.city === activeCity.value)) {
      activeCity.value = next[0].city;
    }
  },
);

const otherCities = computed(() =>
  TAIWAN_REGIONS.map((r) => r.city).filter(
    (c) => !(POPULAR_CITIES as readonly string[]).includes(c),
  ),
);

const visibleCities = computed(() =>
  showMoreCities.value
    ? [...POPULAR_CITIES, ...otherCities.value]
    : [...POPULAR_CITIES],
);

const activeCityDistricts = computed(() => getDistrictsForCity(activeCity.value));

const commuteModeOptions: Array<{ value: CommuteMode; label: string }> = [
  { value: 'mrt', label: '捷運' },
  { value: 'train', label: '台鐵' },
  { value: 'bus', label: '公車' },
  { value: 'drive', label: '開車' },
  { value: 'scooter', label: '騎車' },
  { value: 'walk_bike', label: '步行／單車' },
];

const advancedSummary = computed(() => {
  const parts: string[] = [];
  if (location.value.excludedAreas.length > 0) {
    parts.push(`排除 ${location.value.excludedAreas.length} 區`);
  }
  if (location.value.landmarks.length > 0) {
    parts.push(`${location.value.landmarks.length} 個地標`);
  }
  if (location.value.commute.destination.trim()) {
    parts.push(
      `到${location.value.commute.destination.trim()} ${location.value.commute.maxOneWayMinutes}分內`,
    );
  }
  return parts.length > 0 ? parts.join('・') : '未設定';
});

function syncLocationFromKeys(keys: string[]) {
  const uniqueKeys = Array.from(new Set(keys));
  const cities = Array.from(
    new Set(
      uniqueKeys
        .map((k) => k.split('・')[0])
        .filter((c): c is string => Boolean(c)),
    ),
  );
  location.value.districts = uniqueKeys;
  location.value.cities = cities;
  costStore.saveAllDrafts();
}

function toggleDistrict(city: string, district: string) {
  const key = buildDistrictKey(city, district);
  const currentKeys = selectedRegions.value.map((item) => item.key);
  if (selectedKeySet.value.has(key)) {
    syncLocationFromKeys(currentKeys.filter((k) => k !== key));
  } else {
    syncLocationFromKeys([...currentKeys, key]);
  }
}

function removeRegionChip(key: string) {
  const currentKeys = selectedRegions.value.map((item) => item.key);
  syncLocationFromKeys(currentKeys.filter((k) => k !== key));
}

function clearAllRegions() {
  syncLocationFromKeys([]);
}

function clearActiveCityRegions() {
  const currentKeys = selectedRegions.value
    .filter((item) => item.city !== activeCity.value)
    .map((item) => item.key);
  syncLocationFromKeys(currentKeys);
}

function toggleCommuteMode(mode: CommuteMode) {
  const idx = location.value.commute.modes.indexOf(mode);
  if (idx >= 0) location.value.commute.modes.splice(idx, 1);
  else location.value.commute.modes.push(mode);
  costStore.saveAllDrafts();
}

function addLandmark() {
  const val = landmarkInput.value.trim();
  if (!val) return;
  if (!location.value.landmarks.includes(val)) {
    location.value.landmarks.push(val);
    costStore.saveAllDrafts();
  }
  landmarkInput.value = '';
}

function removeLandmark(val: string) {
  location.value.landmarks = location.value.landmarks.filter((item) => item !== val);
  costStore.saveAllDrafts();
}

function addExcludedArea() {
  const val = excludedInput.value.trim();
  if (!val) return;
  if (!location.value.excludedAreas.includes(val)) {
    location.value.excludedAreas.push(val);
    costStore.saveAllDrafts();
  }
  excludedInput.value = '';
}

function removeExcludedArea(val: string) {
  location.value.excludedAreas = location.value.excludedAreas.filter(
    (item) => item !== val,
  );
  costStore.saveAllDrafts();
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">B</span>
        <h2 class="h6 fw-bold mb-0">想找的地區</h2>
      </div>
      <span class="small text-secondary">
        已選 <strong class="text-primary">{{ selectedRegions.length }}</strong> 個行政區
      </span>
    </div>

    <!-- 1. 頂部「已選地區」總覽晶片區 -->
    <div
      class="p-2 p-md-3 rounded-3 border mb-3"
      style="background-color: #f8fafc; border-color: #e2e8f0 !important"
    >
      <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
        <span class="small fw-semibold text-dark">已選地區</span>
        <button
          v-if="selectedRegions.length > 0"
          type="button"
          class="btn btn-link btn-sm text-secondary text-decoration-none p-0"
          @click="clearAllRegions"
        >
          清除全部
        </button>
      </div>

      <div v-if="selectedRegions.length === 0" class="small text-secondary py-1">
        尚未選擇任何區域，請在下方先選縣市、再勾選行政區。
      </div>

      <div v-else class="d-flex flex-wrap gap-2">
        <span
          v-for="item in selectedRegions"
          :key="item.key"
          class="badge rounded-pill bg-primary text-white d-inline-flex align-items-center gap-1 px-3 py-2 fw-medium"
          style="font-size: 0.82rem"
        >
          <span>{{ item.label }}</span>
          <button
            type="button"
            class="btn-close btn-close-white ms-1"
            style="font-size: 0.55rem"
            :aria-label="`移除 ${item.label}`"
            @click="removeRegionChip(item.key)"
          ></button>
        </span>
      </div>

      <div v-if="errors['location.cities']" class="text-danger small mt-2">
        {{ errors['location.cities'] }}
      </div>

      <!-- 若已設定排除區域，用明顯不同淺紅色系獨立呈現，避免與主選混淆 -->
      <div
        v-if="location.excludedAreas.length > 0"
        class="mt-2 pt-2 border-top d-flex flex-wrap align-items-center gap-1"
      >
        <span class="small text-danger-emphasis fw-semibold me-1">已排除：</span>
        <span
          v-for="ex in location.excludedAreas"
          :key="ex"
          class="badge rounded-pill bg-danger-subtle text-danger-emphasis border border-danger-subtle d-inline-flex align-items-center gap-1 px-2 py-1"
        >
          <span>排除：{{ ex }}</span>
          <button
            type="button"
            class="btn-close"
            style="font-size: 0.5rem"
            :aria-label="`移除排除區域 ${ex}`"
            @click="removeExcludedArea(ex)"
          ></button>
        </span>
      </div>
    </div>

    <!-- 2. 縣市切換列（帶已選行政區計數） -->
    <div class="mb-3">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="small fw-semibold text-secondary">步驟 1：切換縣市</span>
        <button
          type="button"
          class="btn btn-link btn-sm text-decoration-none p-0"
          @click="showMoreCities = !showMoreCities"
        >
          {{ showMoreCities ? '收合其他縣市' : '顯示全部縣市' }}
        </button>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <button
          v-for="city in visibleCities"
          :key="city"
          type="button"
          class="btn btn-sm rounded-pill d-inline-flex align-items-center gap-1"
          :class="
            activeCity === city
              ? 'btn-primary fw-semibold'
              : countsByCity[city]
                ? 'bg-primary-subtle text-primary-emphasis border border-primary-subtle fw-semibold'
                : 'btn-white bg-white border text-secondary'
          "
          @click="activeCity = city"
        >
          <span>{{ city }}</span>
          <span
            v-if="countsByCity[city]"
            class="badge rounded-pill"
            :class="
              activeCity === city
                ? 'bg-white text-primary'
                : 'bg-primary text-white'
            "
            style="font-size: 0.7rem"
          >
            {{ countsByCity[city] }}
          </span>
        </button>
      </div>
    </div>

    <!-- 3. 行政區高對比多選按鈕 -->
    <div class="mb-3">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="small fw-semibold text-secondary">
          步驟 2：勾選「{{ activeCity }}」行政區
        </span>
        <button
          v-if="countsByCity[activeCity]"
          type="button"
          class="btn btn-link btn-sm text-secondary text-decoration-none p-0"
          @click="clearActiveCityRegions"
        >
          清除{{ activeCity }}已選（{{ countsByCity[activeCity] }}）
        </button>
      </div>

      <div class="row g-2">
        <div
          v-for="district in activeCityDistricts"
          :key="`${activeCity}-${district}`"
          class="col-4 col-sm-3"
        >
          <button
            type="button"
            class="hs-district-btn w-100 px-2 d-inline-flex align-items-center justify-content-center gap-1"
            :class="{
              'is-selected': selectedKeySet.has(buildDistrictKey(activeCity, district)),
            }"
            :aria-pressed="selectedKeySet.has(buildDistrictKey(activeCity, district))"
            @click="toggleDistrict(activeCity, district)"
          >
            <i
              v-if="selectedKeySet.has(buildDistrictKey(activeCity, district))"
              class="bi bi-check-lg"
            ></i>
            <span class="text-truncate">{{ district }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 4. 獨立收合：進階區域、排除區域與通勤設定 -->
    <div class="pt-3 border-top">
      <button
        type="button"
        class="hs-collapse-trigger"
        :aria-expanded="showAdvanced"
        @click="showAdvanced = !showAdvanced"
      >
        <span class="small fw-semibold text-dark">進階區域與通勤設定</span>
        <span class="d-inline-flex align-items-center gap-2 small text-secondary">
          <span class="text-truncate" style="max-width: 170px">{{ advancedSummary }}</span>
          <i class="bi" :class="showAdvanced ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
        </span>
      </button>

      <div v-if="showAdvanced" class="mt-3 p-3 rounded-3 bg-light border">
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-danger-emphasis" for="excluded-area-input">
              排除區域（命中即硬性排除）
            </label>
            <div class="input-group input-group-sm">
              <input
                id="excluded-area-input"
                v-model="excludedInput"
                type="text"
                class="form-control"
                placeholder="例：基隆市・暖暖區、板橋浮洲"
                @keydown.enter.prevent="addExcludedArea"
              />
              <button type="button" class="btn btn-outline-danger" @click="addExcludedArea">
                加入排除
              </button>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold" for="landmark-input">指定地標／車站</label>
            <div class="input-group input-group-sm">
              <input
                id="landmark-input"
                v-model="landmarkInput"
                type="text"
                class="form-control"
                placeholder="例：捷運江子翠站"
                @keydown.enter.prevent="addLandmark"
              />
              <button type="button" class="btn btn-outline-primary" @click="addLandmark">
                新增
              </button>
            </div>
            <div v-if="location.landmarks.length > 0" class="d-flex flex-wrap gap-1 mt-2">
              <span
                v-for="tag in location.landmarks"
                :key="tag"
                class="badge bg-white text-dark border d-inline-flex align-items-center gap-1"
              >
                {{ tag }}
                <button
                  type="button"
                  class="btn-close"
                  style="font-size: 0.5rem"
                  aria-label="移除地標"
                  @click="removeLandmark(tag)"
                ></button>
              </span>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold" for="commute-dest-input">主要通勤目的地</label>
            <input
              id="commute-dest-input"
              v-model="location.commute.destination"
              type="text"
              class="form-control form-control-sm"
              placeholder="例：台北車站、台北 101"
              @input="costStore.saveAllDrafts()"
            />
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold" for="commute-minutes-input">
              單程通勤上限
            </label>
            <div class="input-group input-group-sm">
              <input
                id="commute-minutes-input"
                v-model.number="location.commute.maxOneWayMinutes"
                type="number"
                min="5"
                max="180"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['location.commute.maxOneWayMinutes']) }"
                @input="costStore.saveAllDrafts()"
              />
              <span class="input-group-text">分鐘內</span>
              <div v-if="errors['location.commute.maxOneWayMinutes']" class="invalid-feedback">
                {{ errors['location.commute.maxOneWayMinutes'] }}
              </div>
            </div>
          </div>

          <div class="col-12">
            <label class="form-label small fw-semibold d-block">通勤方式</label>
            <div class="d-flex flex-wrap gap-1">
              <button
                v-for="opt in commuteModeOptions"
                :key="opt.value"
                type="button"
                class="btn btn-sm"
                :class="
                  location.commute.modes.includes(opt.value)
                    ? 'btn-primary'
                    : 'btn-white bg-white border text-secondary'
                "
                @click="toggleCommuteMode(opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="col-12 d-flex flex-column gap-2">
            <div class="form-check form-switch mb-0">
              <input
                id="switch-adjacent"
                v-model="location.acceptAdjacentDistricts"
                class="form-check-input"
                type="checkbox"
                @change="costStore.saveAllDrafts()"
              />
              <label class="form-check-label small" for="switch-adjacent">
                接受鄰近行政區
              </label>
            </div>

            <div class="form-check form-switch mb-0">
              <input
                id="switch-extend-commute"
                v-model="location.commute.willingToExtendForBetterValue"
                class="form-check-input"
                type="checkbox"
                @change="costStore.saveAllDrafts()"
              />
              <label class="form-check-label small" for="switch-extend-commute">
                願意增加通勤時間換取更佳空間或總價
              </label>
            </div>

            <div
              v-if="location.commute.willingToExtendForBetterValue"
              class="input-group input-group-sm"
              style="max-width: 240px"
            >
              <span class="input-group-text">可多接受</span>
              <input
                v-model.number="location.commute.extraMinutesAcceptable"
                type="number"
                min="5"
                max="60"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['location.commute.extraMinutesAcceptable']) }"
                @input="costStore.saveAllDrafts()"
              />
              <span class="input-group-text">分鐘</span>
              <div v-if="errors['location.commute.extraMinutesAcceptable']" class="invalid-feedback">
                {{ errors['location.commute.extraMinutesAcceptable'] }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
