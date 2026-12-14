# CLAUDE.md — Project Context

> Last updated: 2026-12-14（第五輪：產品設定分簡易／進階兩種模式、營運設定收起時存檔按鈕仍可見、正職拆本薪／伙食費／負擔率＋正職與兼職可收合）

## Project Overview

愛嬌冰店（Aikyo）的**互動式損益平衡分析工具**。單頁 HTML + 一個 Vercel serverless function，讓經營團隊掌握固定成本結構、找到損益平衡點（BEP），並以此為 baseline 規劃盈利策略。部署在 Vercel（https://aikyo-bep.vercel.app），有密碼閘門保護。功能清單與產品定位詳見 [README.md](README.md)。

## Tech Stack

- **單頁 HTML**（`index.html`）+ 一個 Vercel serverless function（`api/save-items.js`）
- Tailwind CSS 3（CDN）
- Chart.js 4.4（CDN）
- 字型：Noto Sans TC（中文）/ Inter（數字，tabular-nums）
- 部署：Vercel（push to main 自動部署，aikyo-bep.vercel.app）
- 密碼閘門：SHA-256 hash 比對，sessionStorage 保持登入
- 設定資料（CMS）：`config.json` 存於 repo。前端 fetch 後渲染品項 + 套用預設值；編輯時透過 `/api/save-config` 用 GitHub API commit 回 main

### config.json 結構

```jsonc
{
  "flavors": [{ "name": "牛奶", "active": true }, ...],     // 口味（1–5）；active = 目前在賣，缺省視為 true
  "types":   [{ "name": "🍦 霜淇淋", "active": true }, ...], // 品項類型（1–4）；同上
  "matrix":  [[{ "price": 130, "gm": 70 }, ...]], // flavors × types；gm 可有 1 位小數（食材成本反推）
  "defaults": {
    "operations": { "weekdayDays": 4, "weekdayHours": 6, "weekendDays": 2, "weekendHours": 7 },  // 週一公休；週二～五每天 6h、週六日每天 7h
    "staffing":   { "fulltimeBase": 40000, "fulltimeMeal": 2167, "fulltimeOnCostPct": 19.5,  // 正職本薪／伙食費／負擔率（0–60），三欄可缺省
                    "ptHours": 26, "ptWage": 200, "ptOnCostPct": 6.2 },
    "fixedCosts": { "rent": 13000, "utilities": 4400, "depreciation": 11590, "depreciationEnabled": false, "other": 0 },  // other 可缺省 = 0
    "b2b":        { "rebate": 10 },
    "b2bRevenue": 0,                    // 酒場銷售總營業額（月）；> 0 時改用總營業額算法，缺省 = 0
    "productMode": "simple",            // 'simple' | 'advanced'；缺省 = simple
    "simpleGm": 69.8,                   // 簡易模式平均毛利率（0–100，1 位小數）；缺省 = 69.8
    "simpleAvgPrice": 178,              // 簡易模式平均單價（> 0）；缺省 = 178
    "salesMix":   [[40, 20, 0, 0], [10, 10, 0, 0]]  // 跟 matrix 同形狀（flavors × types）
  }
}
```

`productMode`／`simpleGm`／`simpleAvgPrice` 三欄都可缺省（目前 repo 的 `config.json` 還沒有，下次任何「存為預設值」才會寫入）；缺省 = 簡易模式 + HTML 內建初始值 69.8% / 178。初始值來源：預設銷售組合 [[40,20,0,0],[10,10,0,0]] 的混合毛利率 9,915 ÷ 14,200 = 69.82% → 69.8%；平均單價 = 月營業額 ÷ 月份數 = 14,200 ÷ 80 = 177.5 → 178。Server 有送才檢查（mode 兩值、毛利率 0–100、單價 > 0 且 ≤ 10,000），缺省不寫。

**正職三欄**：目前 repo 的 `config.json` 還是舊的 `staffing.fulltimeCost: 50400`，下次「存為預設值」才會換成三欄。只有總額（`staffing.fulltimeCost` 或更舊的 `fixedCosts.fulltime`）時 `splitFulltimeCost()` 拆開：伙食費 2,167、負擔率 19.5%、本薪 = 總額 ÷ 1.195 − 2,167（四捨五入、最小 0；總額小於 2,590 時伙食費也跟著縮，總額 0 → 全 0，不會憑空多出成本）。50,400 → 本薪 40,009，總額仍是 50,400。`index.html` 與 `api/save-config.js` 各有一份同算法的 `splitFulltimeCost`，改一邊要改另一邊。舊頁面（還沒重新整理）存檔只送 `fulltimeCost` → server 接受並拆成三欄寫入，不回 400。

**舊格式轉換**（`applyDefaults()`）：舊版 `operations.days/hours/ptPct/ptCount`、`fixedCosts.fulltime` 仍可讀 —— 正職取 `fixedCosts.fulltime`（照上面拆開）、兼職時薪取 `operations.ptWage`，營業時間 / 兼職時數 / 負擔率改用 HTML 內建預設值；`salesMix` 形狀不符時依索引對齊、缺的補 0；`flavors[i].active` / `types[j].active` 缺省一律當作在賣。Server 收到舊格式（沒有 `weekdayDays` 或 `staffing`）會回 400「頁面版本過舊，請重新整理」，不會寫入。

## Directory Structure

```
.
├── index.html         # 主應用，包含 HTML + CSS + JS
├── config.json        # CMS 資料：品項 + 營運/固定成本預設值
├── favicon.svg        # 橘底圓形 + 白色「愛」字
├── api/
│   └── save-config.js # Vercel serverless function，驗證密碼後 commit config.json
├── README.md         # 專案說明（對外）
├── CLAUDE.md         # AI session context（本檔）
└── .claude/          # Claude Code 設定
```

沒有 `package.json`、沒有 build pipeline、沒有 node_modules。前端邏輯都在 `index.html`，serverless function 用 CommonJS 寫一個檔案搞定。

### Vercel 環境變數（必設）

| 變數 | 說明 |
|---|---|
| `GITHUB_TOKEN` | Fine-grained PAT，限本 repo `Contents: Read & Write` |
| `GITHUB_REPO`  | `terrelyeh/Aikyo-BEP` |

## Architecture — index.html 結構

### HTML 區塊（由上到下）

| 區塊 | 說明 |
|---|---|
| Password Gate | SHA-256 密碼閘門，通過後 `sessionStorage` 記住 |
| Header | 標題、人事標籤（跟參數連動，例「正職＋兼職 26 小時／月」）、POS 外連結 |
| LEFT: Controls | 左欄 360px，5 張卡片由上到下 |
| RIGHT: Results | 右欄自適應，結果即時更新 |
| Footer | 免責聲明、GitHub 連結 |

### 左側控制卡片（5 張）

1. **產品設定** — 標題列：`簡易｜進階` 切換（`setProductMode`）＋ `💾 存為預設值`（兩種模式都看得到）。**簡易（預設）**：只有「平均毛利率 %」「平均單價 元／份」兩格（`simple_gm`／`simple_price`），不可收合。**進階**（`adv_wrap`，預設收起，點標題展開；同一 session 記住展開）：右上 `✏️ 編輯口味/品項`、「目前在賣」口味／品項各一排勾選框＋口味 × 品項矩陣（從 `config.json` 載入），每格可調售價 + 毛利率 slider，或直接輸入食材成本反推毛利率（售價 0 時不反推）；`✏️ 編輯口味/品項` → modal 增刪改名 + 寫回 GitHub（salesMix 會跟著改形狀）。切換模式不改任何資料、不自動存檔
2. **通路設定** — 酒場合作 B2B toggle（選用模組），返利比例可調（預設 10%）。**簡易模式**：各品項月售量整塊隱藏（`b2b_qty_wrap`，資料保留），一律用「總營業額 × (簡易平均毛利率 − 變動成本率) × (1 − 返利)」；總營業額 0 → 貢獻 0，`b2b_method` 紅字「請填酒場銷售總營業額」。**進階模式**如下：各品項月售量區預設收起，標題「各品項月售量（共 N 份）」只計在賣品項、沒在賣的不顯示；下方「酒場銷售總營業額（月）」有填（> 0）就改用「總營業額 × 銷售組合平均毛利率（扣變動成本、只計在賣）× (1 − 返利)」，品項份數不計，`b2b_method` 一行字標明目前算法
3. **營運設定**（預設收起，同一 session 記住展開；收起時標題下方一行顯示「每月營業 X 天、共 Y 小時」，`💾 存為預設值` 收起、展開都在標題列）— 每週平日天數 / 平日每天小時 / 每週週末天數 / 週末每天小時（預設週一公休：週二～五 4 天 × 6h、週六日 2 天 × 7h）；自動顯示每月營業天數與時數（每週合計 × 52 ÷ 12）；`💾 存為預設值`
4. **變動成本** — 每筆交易變動成本率 slider（0-30%），含可收合的參考區間
5. **每月固定成本** — 房租、水電、折舊（toggle）、其他固定成本（單一金額）；人事是兩個可收合區塊（`toggleCard('ft')`／`toggleCard('pt')`，預設收起、同 session 記住；收起時標題列只顯示「正職每月成本 約 X 元」「兼職每月成本 約 Y 元」，展開時顯示「正職薪資」「兼職」）：**正職薪資** = 本薪 `ft_base` 40,000、伙食費 `ft_meal` 2,167、公司負擔率 `ft_oncost` 19.5%（本薪＋伙食費都 0 = 全兼職）；**兼職** = 每月時數 / 時薪 / 公司負擔率（時數預設 26 = 正職每週上 5 天、兼職補 1 天的平日 6h × 52 ÷ 12 = 26）＋涵蓋率小字。「正職 0 且涵蓋 < 100%」紅字 `pt_coverage_warn` 放在兩個區塊外面，收起時也看得到。`💾 存為預設值` 在卡片標題列，區塊收起時一樣可見

### 右側結果區塊

1. **BEP 結果卡**（`bep-glow`）— 大數字 + 目標月利潤輸入 + 公式說明 + Reset 按鈕
2. **銷量目標情境卡**（`result-card`）— 動態：每品項一顆「全 X」 + 「平均混合」 + 「自訂」，月日時銷量 + 對比表。簡易模式隱藏「銷售組合／平均銷售」切換與兩個檢視（`vm_toggle`、`view_*`），只留一行 `s_simple_hint`「進階模式才有品項明細」＋月日時三格
3. **免責說明** — 提醒變動成本率需自行調整
4. **損益敏感度圖** — Chart.js 折線圖，綠色獲利 / 紅色虧損
5. **固定成本結構** — 水平長條圖，各項佔比

### 核心公式

```
目標營業額 = (固定成本 − 酒場貢獻 + 目標利潤) ÷ (毛利率 − 變動成本率)
```

- 簡易模式：毛利率 = 簡易平均毛利率；份數 = 營業額 ÷ 簡易平均單價（`simpleScn`，不動 `currentScenario`／`viewMode`，切回進階維持原檢視）
- 目標利潤 = 0 時 → 就是 BEP（損益平衡）
- 酒場未開啟時 → 酒場貢獻 = 0
- 變動成本率 = 0 時 → 分母退化為毛利率，結果卡會提醒「尚未計入金流手續費與包材」

```
每月營業天數 = (平日天數 + 週末天數) × 52 ÷ 12
每月營業時數 = (平日天數 × 平日時數 + 週末天數 × 週末時數) × 52 ÷ 12
每日份數 = 月份數 ÷ 每月營業天數；每小時份數 = 月份數 ÷ 每月營業時數
正職月成本 = round((本薪 + 伙食費) × (1 + 正職公司負擔率))   // 預設 (40,000 + 2,167) × 1.195 = 50,390
兼職月成本 = 每月時數 × 時薪 × (1 + 公司負擔率)
兼職涵蓋率 = 兼職每月時數 ÷ 每月營業時數
固定成本 = 房租 + 水電 + 折舊(可關) + 其他固定成本 + 正職每月成本 + 兼職月成本
```

- **目前在賣（active）**：`getCells()` 每格帶 `active = flavors[f].active && types[t].active`。沒勾的格子：銷售組合比例視為 0、其餘重新正規化；「全 X」「平均混合」只用在賣的格子（整排沒在賣的「全 X」不列，選中時退回平均混合）；酒場貢獻也不計。價格、毛利率、比例、酒場月售量都保留
- **分母 ≤ 0 不印 ∞／NaN**：BEP 為 Infinity（毛利率 ≤ 變動成本率、銷售組合全 0、或沒有任何在賣的口味／品項）→ 數字顯示「—」，`bep_note`／`s_note`／`chart_note` 顯示原因、敏感度圖隱藏；營業天數／時數為 0 → 每日／每小時顯示「—」；BEP = 0（固定成本全 0 或酒場貢獻已抵掉）→ 圖隱藏並說明

- 敏感度圖的損益線用「固定成本 − 酒場貢獻」，所以交叉點 = BEP 數字
- 全通路綜合毛利率 =（直營毛利（扣變動成本）+ 酒場貢獻）÷ 全通路營業額

### JS 結構

- `checkPW()` — 密碼驗證（SHA-256），通過後把原始密碼存 `sessionStorage.aikyo_pw` 以供 API 認證
- `bootstrap()` — fetch `config.json` → `applyDefaults()` 把 `defaults.*` 套到 input value（含舊格式轉換）→ 渲染所有動態區塊 → `calc()`
- `calc()` — 主計算函式，所有輸入 `onchange` / `oninput` 都呼叫它，內部用 `getCells()` 攤平的口味 × 品項格子
- `setProductMode(mode)` / `applyProductMode()` — 簡易／進階切換：切換鈕樣式、左右兩邊顯示/隱藏，最後走 `setViewMode(viewMode)` → `calc()`
- `renderActiveToggles` / `onActiveToggle(kind, i, on)` — 「目前在賣」勾選框，改完重渲染並 `calc()`（不自動存檔）
- `renderMatrix` / `renderB2BQty` / `renderScenarioButtons` / `renderCustomMix` — 依 `flavors` × `types` 重渲染對應區塊
- `setScenario(key)` — `'type_<i>' | 'flavor_<i>' | 'avg' | 'custom'`
- `readCurrentConfig()` — 從目前所有 inputs 組出完整 config 物件
- `saveConfig(config)` — 共用：POST 到 `/api/save-config`，回傳 server 清洗後的 config
- `openItemsModal()` / `saveItemsToGitHub()` — 品項編輯 modal，按 save 時呼叫 `saveConfig`
- `saveDefaults(kind)` — 「存為預設值」按鈕用，把目前 inputs 整包寫回（`kind` 只決定 button 視覺狀態，server 永遠收整份 config）

## Conventions

- **所有數字用 `.num` class**：`font-family: Inter; font-variant-numeric: tabular-nums`
- **色彩系統**：橘色 `#E8744F`（主色 / BEP）、綠色 `#059669`（目標利潤模式）、紫色 `#9333EA`（B2B 酒場）、藍色 `#3B82F6`（PT 相關）、玫瑰 `#F43F5E`（變動成本）
- **卡片樣式**：`.card`（基本白卡）、`.bep-glow`（BEP 結果，多層陰影）、`.result-card`（情境卡，立體陰影）
- **背景**：暖色工程圖紙風格（`#E8E0D3` + 格線）
- **密碼不以明文存在 source 中**，只存 SHA-256 hash
- **B2B 酒場通路是選用模組**，所有 B2B 相關的 UI 和計算都由 `b2b_enabled` toggle 控制，預設關閉
- **變動成本率也作用在酒場貢獻**：逐品項月售量與「總營業額」兩種算法同一口徑 —— 毛利 = 營業額 ×（毛利率 − 變動成本率），返利 = 毛利 × X%，貢獻 = 毛利 − 返利（只計在賣品項）

## Current Status

功能清單詳見 [README.md](README.md)。

### 🔜 Next Steps

- 參數快照 / 情境對比（保守版 vs 樂觀版並排）
- 匯出為圖片 / PDF
- 敏感度圖加上「預估營業額」標記線
- 季節性模擬（淡旺季）

## Deployment

```bash
# 本地預覽 — 直接開瀏覽器
open index.html

# 部署 — push to main，Vercel 自動部署
git push origin main
```

## Common Pitfalls

- **BEP 公式分母不能為零**：如果 `毛利率 ≤ 變動成本率`，BEP 會變成 Infinity。程式碼有 `effectiveGM > 0` 的 guard，但要注意不要讓 slider 設到不合理的值
- **B2B 貢獻只抵固定成本，不影響變動成本計算**：酒場的毛利貢獻（先扣變動成本率，再扣「返還毛利的 X%」，預設 10%）直接從固定成本分子扣除；直營 BEP 分母的變動成本率只作用在直營營業額
- **人事是刻意簡化的輸入**：正職只拆本薪、伙食費、一個合計負擔率（預設 19.5%，2026 年勞保、健保、勞退、職災概算）；兼職只用一個公司負擔率（預設 6.2% = 職災 0.19% + 勞退 6%；加勞健保約 19.8%，概算）。不做級距查表、不再細拆保險項目、不做費率常數區
- **salesMix 必須跟 matrix 同形狀**：編輯口味/品項時 modal 會同步增刪 `editMix`，server 存檔時也會對齊；之前曾因舊 3 × 2 形狀殘留，讓後加的品項銷量永遠是 0
- **酒場月售量 `b2bQty` 同理**：modal 用 `editB2B` 跟著增刪（不存檔，只在畫面上對齊）；只靠 `syncRuntimeArrays()` 依索引保留的話，刪掉第 1 個口味會讓其他口味的月售量往前錯位
- **密碼 hash 寫死在 JS 裡**：改密碼需要重新算 SHA-256 hash 並**同時更新兩處** — `index.html` 的 `PW_HASH` + `api/save-config.js` 的 `PW_HASH`，否則 CMS 寫回會 401
- **CMS 認證流程**：login 時把原始密碼存 `sessionStorage.aikyo_pw`，存檔時 POST 給 serverless function；function 用 GitHub PAT (`GITHUB_TOKEN` env) 寫 `config.json` 回 main，會觸發 Vercel 自動部署 → 頁面下次 reload 才會看到新值
- **CMS 寫回永遠是整份 config**：所有 save 動作（品項 / 營運預設 / 固定成本預設）都送整份 `config.json` 到 `/api/save-config`，server 不做 partial merge — 前端 `readCurrentConfig()` 必須涵蓋所有目前狀態，否則會清掉沒讀到的欄位
- **舊 session 無密碼**：CMS 上線前的 session 沒存 `aikyo_pw`，bootstrap 會自動清掉 `aikyo_auth` 強制重新登入，避免存檔時 401
- **Chart.js 的 borderColor 用 function 而非固定值**：因為要做綠紅漸層切換，如果改成固定色會失去效果
