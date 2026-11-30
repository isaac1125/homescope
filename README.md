# HomeScope｜AI 自住購屋研究所

> 「不是只幫使用者找到買得起的房子，而是幫使用者找到真正住得起、住得久的房子。」

本儲存庫目前完成 **Phase 1：互動式條件設定與總成本試算**（Monorepo-lite：`shared/` + `web/`）。

## 專案結構

- `shared/`：零框架依賴的純 TypeScript 領域核心
  - `src/types/`：購屋條件、總成本、房源（支援缺值 `null` 與四級證據）、硬性篩選型別定義
  - `src/domain/cost-engine.ts`：購屋總成本計算引擎、建議成交價上限反推、三情境試算（保守／合理議價／積極議價）
  - `src/domain/budget-status.ts`：四段預算警示燈號（綠 `<85%`／黃 `85%–95%`／紅 `>95%–100%`／超預算 `>100%`）
  - `src/domain/hard-filter.ts`：硬性條件過濾器（超預算、頂樓完全排除、樓層缺值不臆測頂樓、排除區域、必要電梯）
  - `src/validation/criteria-validator.ts`：繁體中文表單驗證規則
- `web/`：Vue 3 + TypeScript + Vite + Bootstrap 5 + Vue Router + Pinia 前端應用
  - 採 **Bright & Airy Light-First** 明亮清爽風格與 Mobile-First RWD 佈局
  - A–E 五大購屋條件區塊、可抽換 `NaturalLanguageParser` 介面 + 本地規則式 Mock 解析器與確認 Modal
  - 7 筆邊界測試假房源 Fixture 即時試算預覽與單件總成本覆寫抽屜
  - `LocalStorageRepository` 隔離資料存取（Phase 2–5 可無痛替換為 Firestore）

## 本機開發與驗證指令

```bash
npm install
npm run typecheck
npm run test
npm run build
npm run dev
```

啟動開發伺服器後，開啟瀏覽器前往 `http://127.0.0.1:5173`。
