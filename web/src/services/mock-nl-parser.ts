import type {
  BuildingType,
  CommuteMode,
  ConditionGrade,
  LayoutOption,
} from '@homescope/shared';
import { TAIWAN_REGIONS } from '@/data/taiwan-regions';
import type {
  NaturalLanguageParser,
  ParsedCriteriaPatch,
  ParsedCriteriaProposal,
  ParsedFieldProposal,
} from './nl-parser.interface';

const CITY_ALIASES: Array<{ keyword: string; city: string }> = [
  { keyword: '台北', city: '台北市' },
  { keyword: '臺北', city: '台北市' },
  { keyword: '新北', city: '新北市' },
  { keyword: '桃園', city: '桃園市' },
  { keyword: '新竹市', city: '新竹市' },
  { keyword: '新竹縣', city: '新竹縣' },
  { keyword: '竹北', city: '新竹縣' },
  { keyword: '台中', city: '台中市' },
  { keyword: '臺中', city: '台中市' },
  { keyword: '台南', city: '台南市' },
  { keyword: '臺南', city: '台南市' },
  { keyword: '高雄', city: '高雄市' },
  { keyword: '基隆', city: '基隆市' },
];

const CONDITION_NOTE_KEYWORDS = [
  '不要漏水',
  '不要壁癌',
  '不要海砂屋',
  '不要凶宅',
  '管線要好',
  '水電管線要好',
  '不想花時間監工',
  '不要豪華裝潢',
  '採光好',
  '通風好',
  '環境安靜',
];

function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

export class MockNaturalLanguageParser implements NaturalLanguageParser {
  readonly mode = 'mock_rule_based' as const;

  async parse(rawInput: string): Promise<ParsedCriteriaProposal> {
    const rawText = rawInput.trim();
    const matches: ParsedFieldProposal[] = [];
    const patch: ParsedCriteriaPatch = {};
    const matchedSnippets: string[] = [];

    if (!rawText) {
      return {
        rawText,
        parserMode: this.mode,
        matches: [],
        patch: {},
        unrecognizedNotes: [],
      };
    }

    const addMatch = (item: Omit<ParsedFieldProposal, 'id'>) => {
      matches.push({
        id: `nl_${matches.length + 1}_${item.field}`,
        ...item,
      });
      matchedSnippets.push(item.snippet);
    };

    // 1. 總購屋預算（例：總預算 1600 萬、預算1500萬內、1800萬以內）
    const budgetRegex = /(?:總預算|預算|總價)?\s*(\d{3,5})\s*萬(?:以內|內|以下)?/;
    const budgetMatch = rawText.match(budgetRegex);
    if (budgetMatch) {
      const value = Number(budgetMatch[1]);
      if (value >= 100 && value <= 50000) {
        patch.totalBudgetMaxWan = value;
        addMatch({
          field: 'budget.totalBudgetMaxWan',
          label: '總購屋預算上限',
          snippet: budgetMatch[0].trim(),
          summary: `設為 ${value.toLocaleString()} 萬元（硬性上限）`,
          constraintType: 'hard',
          confidence: 'high',
          applyValue: value,
        });
      }
    }

    if (/含裝潢|含修繕|包含裝修|含裝修/.test(rawText)) {
      const snippet = rawText.match(/含裝潢|含修繕|包含裝修|含裝修/)?.[0] ?? '含裝潢';
      patch.includeRenovation = true;
      addMatch({
        field: 'budget.includeRenovation',
        label: '總預算包含裝修費',
        snippet,
        summary: '開啟「包含裝修與修繕費用」',
        constraintType: 'hard',
        confidence: 'high',
        applyValue: true,
      });
    }

    // 2. 排除區域（例：不要林口、排除淡水、不要浮洲）
    const excludedAreas: string[] = [];
    const excludeAreaRegex = /(?:排除|不要買在|不考慮)\s*([\u4e00-\u9fa5]{2,6}(?:區|地區|重劃區)?)/g;
    for (const match of rawText.matchAll(excludeAreaRegex)) {
      const target = match[1].trim();
      if (
        target &&
        !['頂樓', '一樓', '漏水', '壁癌', '豪華裝潢', '公寓', '凶宅'].some((w) =>
          target.includes(w),
        )
      ) {
        excludedAreas.push(target);
        matchedSnippets.push(match[0]);
      }
    }
    if (excludedAreas.length > 0) {
      patch.excludedAreas = unique(excludedAreas);
      addMatch({
        field: 'location.excludedAreas',
        label: '排除區域',
        snippet: patch.excludedAreas.join('、'),
        summary: `新增排除區域：${patch.excludedAreas.join('、')}`,
        constraintType: 'hard',
        confidence: 'medium',
        applyValue: patch.excludedAreas,
      });
    }

    // 3. 縣市與行政區偵測
    const foundCities: string[] = [];
    const foundDistricts: string[] = [];
    const districtSnippets: string[] = [];

    for (const alias of CITY_ALIASES) {
      if (rawText.includes(alias.keyword)) {
        foundCities.push(alias.city);
      }
    }

    for (const region of TAIWAN_REGIONS) {
      for (const district of region.districts) {
        const shortName = district.replace(/[區鄉鎮市]$/, '');
        if (shortName.length >= 2 && rawText.includes(shortName)) {
          // 避免把排除區域也加入目標行政區
          if (excludedAreas.some((ex) => ex.includes(shortName))) {
            continue;
          }
          foundDistricts.push(district);
          foundCities.push(region.city);
          districtSnippets.push(shortName);
        }
      }
    }

    if (foundCities.length > 0) {
      const uniqueCities = unique(foundCities);
      patch.cities = uniqueCities;
      addMatch({
        field: 'location.cities',
        label: '目標縣市',
        snippet: uniqueCities.join('、'),
        summary: `目標縣市設為：${uniqueCities.join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: uniqueCities,
      });
    }

    if (foundDistricts.length > 0) {
      const uniqueDistricts = unique(foundDistricts);
      patch.districts = uniqueDistricts;
      addMatch({
        field: 'location.districts',
        label: '目標行政區',
        snippet: unique(districtSnippets).join('、'),
        summary: `目標行政區設為：${uniqueDistricts.join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: uniqueDistricts,
      });
    }

    // 4. 地標／捷運站與通勤時間
    const landmarks: string[] = [];
    const stationRegex = /((?:捷運|台鐵|高鐵)[\u4e00-\u9fa5A-Za-z0-9]{2,6}站)|(?:近|靠近)\s*([\u4e00-\u9fa5A-Za-z0-9]{2,6}站)/g;
    for (const match of rawText.matchAll(stationRegex)) {
      const station = match[1] ?? match[2];
      if (station) {
        landmarks.push(station);
        matchedSnippets.push(match[0]);
      }
    }
    if (landmarks.length > 0) {
      patch.landmarks = unique(landmarks);
      addMatch({
        field: 'location.landmarks',
        label: '指定地標／車站',
        snippet: patch.landmarks.join('、'),
        summary: `加入車站／地標：${patch.landmarks.join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: patch.landmarks,
      });
    }

    const commuteDestMatch = rawText.match(/(?:到|前往|上班在)\s*([\u4e00-\u9fa5A-Za-z0-9]{2,12}(?:站|園區|商圈|市區|101))/);
    if (commuteDestMatch) {
      patch.commuteDestination = commuteDestMatch[1];
      addMatch({
        field: 'location.commute.destination',
        label: '通勤目的地',
        snippet: commuteDestMatch[0].trim(),
        summary: `通勤目的地設為「${commuteDestMatch[1]}」`,
        constraintType: 'preference',
        confidence: 'medium',
        applyValue: commuteDestMatch[1],
      });
    }

    const commuteMinMatch = rawText.match(/通勤\s*(?:希望|大約|在)?\s*(\d{1,3})\s*分鐘(?:內|以內|以下)?/);
    if (commuteMinMatch) {
      const minutes = Number(commuteMinMatch[1]);
      if (minutes >= 5 && minutes <= 180) {
        patch.maxOneWayMinutes = minutes;
        addMatch({
          field: 'location.commute.maxOneWayMinutes',
          label: '可接受單程通勤時間',
          snippet: commuteMinMatch[0].trim(),
          summary: `單程通勤上限設為 ${minutes} 分鐘`,
          constraintType: 'preference',
          confidence: 'high',
          applyValue: minutes,
        });
      }
    }

    const commuteModes: CommuteMode[] = [];
    if (/捷運|近捷運/.test(rawText)) commuteModes.push('mrt');
    if (/火車|台鐵/.test(rawText)) commuteModes.push('train');
    if (/公車/.test(rawText)) commuteModes.push('bus');
    if (/開車/.test(rawText)) commuteModes.push('drive');
    if (/騎車|機車/.test(rawText)) commuteModes.push('scooter');
    if (commuteModes.length > 0) {
      patch.commuteModes = unique(commuteModes);
      addMatch({
        field: 'location.commute.modes',
        label: '通勤方式',
        snippet: rawText.match(/捷運|近捷運|火車|台鐵|公車|開車|騎車|機車/)?.[0] ?? '大眾運輸',
        summary: `納入通勤方式：${patch.commuteModes.join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: patch.commuteModes,
      });
    }

    // 5. 房型
    const layouts: LayoutOption[] = [];
    const hasThreePlusOne = /3\s*\+\s*1\s*房|可接受\s*3\s*\+\s*1/.test(rawText);
    if (/套房/.test(rawText)) layouts.push('studio');
    if (/(?<!\+\s*)(?:[1一]\s*房)/.test(rawText)) layouts.push('1room');
    if (/[2二兩]\s*房/.test(rawText)) layouts.push('2room');
    if (/[3三]\s*房/.test(rawText) || hasThreePlusOne) layouts.push('3room');
    if (/[4四]\s*房/.test(rawText)) layouts.push('4plus');
    if (layouts.length > 0) {
      patch.layouts = unique(layouts);
      const layoutLabels: Record<LayoutOption, string> = {
        studio: '套房',
        '1room': '一房',
        '2room': '兩房',
        '3room': '三房',
        '4plus': '四房以上',
      };
      addMatch({
        field: 'propertySpec.layouts',
        label: '房型需求',
        snippet: rawText.match(/3\s*\+\s*1\s*房|套房|[1一2二兩3三4四]\s*房/)?.[0] ?? '房型',
        summary: `房型設為：${patch.layouts.map((l) => layoutLabels[l]).join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: patch.layouts,
      });
    }

    if (hasThreePlusOne) {
      const threePlusOneSnippet =
        rawText.match(/3\s*\+\s*1\s*房|可接受\s*3\s*\+\s*1/)?.[0] ?? '3+1房';
      patch.acceptThreePlusOne = true;
      addMatch({
        field: 'propertySpec.acceptThreePlusOne',
        label: '接受 3+1 房',
        snippet: threePlusOneSnippet,
        summary: '開啟「接受 3+1 房」',
        constraintType: 'preference',
        confidence: 'high',
        applyValue: true,
      });
    }

    // 6. 坪數與屋齡
    const minPingMatch = rawText.match(/(\d{1,3})\s*坪(?:以上|起)/);
    if (minPingMatch) {
      const ping = Number(minPingMatch[1]);
      patch.minTotalPing = ping;
      addMatch({
        field: 'propertySpec.minTotalPing',
        label: '最低坪數',
        snippet: minPingMatch[0],
        summary: `最低坪數設為 ${ping} 坪`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: ping,
      });
    }

    const maxAgeMatch = rawText.match(/屋齡\s*(\d{1,2})\s*年(?:以內|內|以下)/);
    if (maxAgeMatch) {
      const age = Number(maxAgeMatch[1]);
      patch.maxBuildingAge = age;
      addMatch({
        field: 'propertySpec.maxBuildingAge',
        label: '屋齡上限',
        snippet: maxAgeMatch[0],
        summary: `屋齡上限設為 ${age} 年`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: age,
      });
    }

    // 7. 電梯、房屋類型與頂樓／一樓政策
    if (/要有電梯|必須有電梯|需要電梯|電梯必要|電梯大樓|三房電梯/.test(rawText)) {
      const snippet =
        rawText.match(/要有電梯|必須有電梯|需要電梯|電梯必要|電梯大樓|三房電梯/)?.[0] ??
        '要有電梯';
      patch.elevatorPolicy = 'required';
      addMatch({
        field: 'propertySpec.floor.elevatorPolicy',
        label: '電梯需求',
        snippet,
        summary: '設為「電梯必要（硬性條件）」',
        constraintType: 'hard',
        confidence: 'high',
        applyValue: 'required',
      });
    }

    const buildingTypes: BuildingType[] = [];
    if (/電梯大樓/.test(rawText)) buildingTypes.push('elevator_building');
    if (/華廈/.test(rawText)) buildingTypes.push('mansion');
    if (/透天/.test(rawText)) buildingTypes.push('townhouse');
    if (/公寓/.test(rawText) && !/不接受.*公寓|不要公寓/.test(rawText)) {
      buildingTypes.push('apartment');
    }
    if (buildingTypes.length > 0) {
      patch.buildingTypes = unique(buildingTypes);
      addMatch({
        field: 'propertySpec.buildingTypes',
        label: '房屋類型',
        snippet: rawText.match(/電梯大樓|華廈|透天|公寓/)?.[0] ?? '房屋類型',
        summary: `房屋類型已更新（共 ${patch.buildingTypes.length} 項）`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: patch.buildingTypes,
      });
    }

    if (/不要頂樓|排除頂樓|完全排除頂樓|不買頂樓/.test(rawText)) {
      const snippet =
        rawText.match(/完全排除頂樓|排除頂樓|不要頂樓|不買頂樓/)?.[0] ?? '不要頂樓';
      patch.topFloorPolicy = 'exclude';
      addMatch({
        field: 'propertySpec.floor.topFloorPolicy',
        label: '頂樓接受度',
        snippet,
        summary: '設為「完全排除頂樓（硬性條件）」',
        constraintType: 'hard',
        confidence: 'high',
        applyValue: 'exclude',
      });
    }

    if (/不要一樓|排除一樓|不要1樓/.test(rawText)) {
      const snippet = rawText.match(/排除一樓|不要一樓|不要1樓/)?.[0] ?? '排除一樓';
      patch.groundFloorPolicy = 'exclude';
      addMatch({
        field: 'propertySpec.floor.groundFloorPolicy',
        label: '一樓接受度',
        snippet,
        summary: '設為「排除一樓（硬性條件）」',
        constraintType: 'hard',
        confidence: 'high',
        applyValue: 'exclude',
      });
    }

    if (/不接受.*四[、,，]?五樓|不要.*四[、,，]?五樓|不爬樓梯/.test(rawText)) {
      const snippet =
        rawText.match(/不接受[^\s，。、]*四[、,，]?五樓|不要[^\s，。、]*四[、,，]?五樓|不爬樓梯/)?.[0] ??
        '不接受公寓四五樓';
      patch.acceptFourthFifthWalkup = false;
      addMatch({
        field: 'propertySpec.floor.acceptFourthFifthWalkup',
        label: '無電梯四、五樓',
        snippet,
        summary: '關閉「接受無電梯公寓四、五樓」',
        constraintType: 'hard',
        confidence: 'high',
        applyValue: false,
      });
    }

    // 8. 裝潢與屋況等級
    let detectedGrade: ConditionGrade | null = null;
    let gradeSnippet = '';
    if (/拎包入住|直接入住|不用裝潢/.test(rawText)) {
      detectedGrade = 'A';
      gradeSnippet = rawText.match(/拎包入住|直接入住|不用裝潢/)?.[0] ?? '拎包入住';
    } else if (/不要豪華裝潢|實用整理|局部整理|簡單整理/.test(rawText)) {
      detectedGrade = 'B';
      gradeSnippet =
        rawText.match(/不要豪華裝潢|實用整理|局部整理|簡單整理/)?.[0] ?? '實用整理';
    } else if (/基礎工程|水電管線要好|水電要好/.test(rawText)) {
      detectedGrade = 'C';
      gradeSnippet = rawText.match(/基礎工程|水電管線要好|水電要好/)?.[0] ?? '基礎工程';
    } else if (/原始屋況|老屋翻修|自己大改/.test(rawText)) {
      detectedGrade = 'D';
      gradeSnippet = rawText.match(/原始屋況|老屋翻修|自己大改/)?.[0] ?? '原始屋況';
    }

    if (detectedGrade) {
      patch.primaryGrade = detectedGrade;
      const gradeTitles: Record<ConditionGrade, string> = {
        A: 'A. 可直接入住',
        B: 'B. 實用整理型',
        C: 'C. 基礎工程完成即可',
        D: 'D. 可接受原始屋況',
      };
      addMatch({
        field: 'conditionSpec.primaryGrade',
        label: '裝潢與屋況等級',
        snippet: gradeSnippet,
        summary: `切換為「${gradeTitles[detectedGrade]}」（將同步連動預設修繕預算）`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: detectedGrade,
      });
    }

    // 9. 屋況補充條件關鍵字
    const conditionNotes = CONDITION_NOTE_KEYWORDS.filter((kw) => rawText.includes(kw));
    if (conditionNotes.length > 0) {
      patch.customConditionNotes = conditionNotes;
      addMatch({
        field: 'conditionSpec.customRequirements',
        label: '屋況補充要求',
        snippet: conditionNotes.join('、'),
        summary: `加入屋況補充條件：${conditionNotes.join('、')}`,
        constraintType: 'preference',
        confidence: 'high',
        applyValue: conditionNotes,
      });
    }

    // 10. 無法結構化之文字片段（保留作為補充條件，不遺漏使用者心聲）
    const clauses = rawText
      .split(/[，,。；;！!\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const unrecognizedNotes = clauses.filter((clause) => {
      return !matchedSnippets.some(
        (snippet) => snippet && (clause.includes(snippet) || snippet.includes(clause)),
      );
    });

    return {
      rawText,
      parserMode: this.mode,
      matches,
      patch,
      unrecognizedNotes,
    };
  }
}

export const defaultNaturalLanguageParser: NaturalLanguageParser =
  new MockNaturalLanguageParser();
