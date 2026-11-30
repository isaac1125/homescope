<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CommuteMode } from '@homescope/shared';
import { getDistrictsByCities, TAIWAN_REGIONS } from '@/data/taiwan-regions';
import { useCriteriaStore } from '@/stores/criteria.store';
import { useCostStore } from '@/stores/cost.store';

const criteriaStore = useCriteriaStore();
const costStore = useCostStore();

const showAdvanced = ref(false);
const landmarkInput = ref('');
const excludedInput = ref('');

const location = computed(() => criteriaStore.criteria.location);
const errors = computed(() => criteriaStore.validation.errors);

const popularCities = ['台北市', '新北市', '桃園市', '新竹市', '新竹縣', '台中市', '台南市', '高雄市'];
const availableDistricts = computed(() =>
  getDistrictsByCities(location.value.cities),
);

const commuteModeOptions: Array<{ value: CommuteMode; label: string }> = [
  { value: 'mrt', label: '捷運' },
  { value: 'train', label: '台鐵' },
  { value: 'bus', label: '公車' },
  { value: 'drive', label: '開車' },
  { value: 'scooter', label: '騎車' },
  { value: 'walk_bike', label: '步行／單車' },
];

function save() {
  costStore.saveAllDrafts();
}

function toggleCity(city: string) {
  const idx = location.value.cities.indexOf(city);
  if (idx >= 0) {
    location.value.cities.splice(idx, 1);
    const validSet = new Set(
      getDistrictsByCities(location.value.cities).map((d) => d.district),
    );
    location.value.districts = location.value.districts.filter((d) =>
      validSet.has(d),
    );
  } else {
    location.value.cities.push(city);
  }
  save();
}

function toggleDistrict(district: string) {
  const idx = location.value.districts.indexOf(district);
  if (idx >= 0) {
    location.value.districts.splice(idx, 1);
  } else {
    location.value.districts.push(district);
  }
  save();
}

function toggleCommuteMode(mode: CommuteMode) {
  const idx = location.value.commute.modes.indexOf(mode);
  if (idx >= 0) {
    location.value.commute.modes.splice(idx, 1);
  } else {
    location.value.commute.modes.push(mode);
  }
  save();
}

function addLandmark() {
  const val = landmarkInput.value.trim();
  if (!val) return;
  if (!location.value.landmarks.includes(val)) {
    location.value.landmarks.push(val);
    save();
  }
  landmarkInput.value = '';
}

function removeLandmark(val: string) {
  location.value.landmarks = location.value.landmarks.filter((item) => item !== val);
  save();
}

function addExcludedArea() {
  const val = excludedInput.value.trim();
  if (!val) return;
  if (!location.value.excludedAreas.includes(val)) {
    location.value.excludedAreas.push(val);
    save();
  }
  excludedInput.value = '';
}

function removeExcludedArea(val: string) {
  location.value.excludedAreas = location.value.excludedAreas.filter(
    (item) => item !== val,
  );
  save();
}
</script>

<template>
  <section class="hs-card p-3 p-md-4 mb-3">
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <span class="hs-section-badge">B</span>
        <div>
          <h2 class="h6 fw-bold mb-0">區域與通勤設定</h2>
          <p class="text-secondary small mb-0">選擇優先生活圈、地標車站與通勤上限，亦可設定硬性排除區域</p>
        </div>
      </div>
    </div>

    <div class="mb-3">
      <label class="form-label fw-semibold small d-block">目標縣市（可複選）</label>
      <div class="d-flex flex-wrap gap-2">
        <button
          v-for="city in popularCities"
          :key="city"
          type="button"
          class="btn btn-sm rounded-pill"
          :class="
            location.cities.includes(city)
              ? 'btn-primary'
              : 'btn-outline-secondary'
          "
          @click="toggleCity(city)"
        >
          {{ city }}
        </button>
      </div>
      <div v-if="errors['location.cities']" class="text-danger small mt-1">
        {{ errors['location.cities'] }}
      </div>
    </div>

    <div v-if="availableDistricts.length > 0" class="mb-3">
      <label class="form-label fw-semibold small d-block">
        目標行政區（依已選縣市聯動，已選 {{ location.districts.length }} 區）
      </label>
      <div class="d-flex flex-wrap gap-1" style="max-height: 120px; overflow-y: auto">
        <button
          v-for="item in availableDistricts"
          :key="`${item.city}-${item.district}`"
          type="button"
          class="btn btn-sm"
          :class="
            location.districts.includes(item.district)
              ? 'bg-primary-subtle text-primary-emphasis border-primary-subtle fw-semibold'
              : 'btn-light border text-secondary'
          "
          @click="toggleDistrict(item.district)"
        >
          {{ item.district }}
        </button>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small" for="landmark-input">指定地標／車站／商圈</label>
        <div class="input-group input-group-sm">
          <input
            id="landmark-input"
            v-model="landmarkInput"
            type="text"
            class="form-control"
            placeholder="例：捷運江子翠站、板橋車站"
            @keydown.enter.prevent="addLandmark"
          />
          <button type="button" class="btn btn-outline-primary" @click="addLandmark">
            新增
          </button>
        </div>
        <div class="d-flex flex-wrap gap-1 mt-2">
          <span
            v-for="tag in location.landmarks"
            :key="tag"
            class="badge bg-info-subtle text-info-emphasis border border-info-subtle d-inline-flex align-items-center gap-1"
          >
            {{ tag }}
            <button
              type="button"
              class="btn-close"
              style="font-size: 0.55rem"
              aria-label="移除地標"
              @click="removeLandmark(tag)"
            ></button>
          </span>
        </div>
      </div>

      <div class="col-12 col-md-6">
        <label class="form-label fw-semibold small" for="commute-dest-input">主要通勤目的地</label>
        <input
          id="commute-dest-input"
          v-model="location.commute.destination"
          type="text"
          class="form-control form-control-sm"
          placeholder="例：台北 101、內湖科學園區、台北車站"
          @input="save"
        />
      </div>

      <div class="col-12 col-md-7">
        <label class="form-label fw-semibold small d-block">通勤方式</label>
        <div class="d-flex flex-wrap gap-1">
          <button
            v-for="opt in commuteModeOptions"
            :key="opt.value"
            type="button"
            class="btn btn-sm"
            :class="
              location.commute.modes.includes(opt.value)
                ? 'bg-primary-subtle text-primary-emphasis border-primary-subtle fw-semibold'
                : 'btn-light border text-secondary'
            "
            @click="toggleCommuteMode(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="col-12 col-md-5">
        <label class="form-label fw-semibold small" for="commute-minutes-input">
          可接受單程通勤時間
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
            @input="save"
          />
          <span class="input-group-text">分鐘內</span>
          <div v-if="errors['location.commute.maxOneWayMinutes']" class="invalid-feedback">
            {{ errors['location.commute.maxOneWayMinutes'] }}
          </div>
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
        <span>{{ showAdvanced ? '收合進階區域設定' : '展開進階設定（其他縣市、排除區域、通勤彈性）' }}</span>
      </button>

      <div v-if="showAdvanced" class="mt-2 p-3 rounded-3 bg-light border">
        <div class="mb-3">
          <label class="form-label small fw-semibold d-block">其他台灣縣市</label>
          <div class="d-flex flex-wrap gap-1">
            <button
              v-for="region in TAIWAN_REGIONS.filter((r) => !popularCities.includes(r.city))"
              :key="region.city"
              type="button"
              class="btn btn-sm"
              :class="
                location.cities.includes(region.city)
                  ? 'btn-primary'
                  : 'btn-outline-secondary bg-white'
              "
              @click="toggleCity(region.city)"
            >
              {{ region.city }}
            </button>
          </div>
        </div>

        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold" for="excluded-area-input">
              硬性排除區域（命中即不推薦）
            </label>
            <div class="input-group input-group-sm">
              <input
                id="excluded-area-input"
                v-model="excludedInput"
                type="text"
                class="form-control"
                placeholder="例：浮洲、淡水、大安區"
                @keydown.enter.prevent="addExcludedArea"
              />
              <button type="button" class="btn btn-outline-danger" @click="addExcludedArea">
                加入排除
              </button>
            </div>
            <div class="d-flex flex-wrap gap-1 mt-2">
              <span
                v-for="ex in location.excludedAreas"
                :key="ex"
                class="badge bg-danger-subtle text-danger-emphasis border border-danger-subtle d-inline-flex align-items-center gap-1"
              >
                排除：{{ ex }}
                <button
                  type="button"
                  class="btn-close"
                  style="font-size: 0.55rem"
                  aria-label="移除排除區域"
                  @click="removeExcludedArea(ex)"
                ></button>
              </span>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <div class="form-check form-switch mb-2">
              <input
                id="switch-adjacent"
                v-model="location.acceptAdjacentDistricts"
                class="form-check-input"
                type="checkbox"
                @change="save"
              />
              <label class="form-check-label small" for="switch-adjacent">
                接受鄰近行政區（Phase 2 搜尋時可自動擴展周邊）
              </label>
            </div>

            <div class="form-check form-switch mb-2">
              <input
                id="switch-extend-commute"
                v-model="location.commute.willingToExtendForBetterValue"
                class="form-check-input"
                type="checkbox"
                @change="save"
              />
              <label class="form-check-label small" for="switch-extend-commute">
                願意增加通勤時間換取更大空間或更低總價
              </label>
            </div>

            <div v-if="location.commute.willingToExtendForBetterValue" class="input-group input-group-sm">
              <span class="input-group-text">可多接受</span>
              <input
                v-model.number="location.commute.extraMinutesAcceptable"
                type="number"
                min="5"
                max="60"
                class="form-control"
                :class="{ 'is-invalid': Boolean(errors['location.commute.extraMinutesAcceptable']) }"
                @input="save"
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
