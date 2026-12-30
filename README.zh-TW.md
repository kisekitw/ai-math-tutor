<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ai-math-tutor-logo-dark.svg" />
    <img src="docs/assets/ai-math-tutor-logo.svg" alt="AI Math Tutor" width="280" />
  </picture>
</p>

<p align="center">
  拍下數學題，在計算紙寫步驟，家教用提問帶你想，不直接給答案。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5.3-black?logo=nextdotjs&logoColor=white" alt="Next.js 16.5.3" />
  <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=black" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4.3.3" />
</p>

<p align="center">
  <a href="./README.md">English</a> | 繁體中文
</p>

<p align="center">
  <img src="docs/screenshots/01-desktop-workspace.png" alt="桌面工作區：已匯入題目、三種筆色，以及蘇格拉底式家教回覆" width="820" />
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/01-desktop-workspace.png" alt="匯入題目後的桌面工作區，含三色手寫與家教提問" />
    </td>
    <td width="50%">
      <img src="docs/screenshots/02-desktop-empty.png" alt="空白桌面工作區，中央是拍照與選圖卡片" />
    </td>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/03-mobile-canvas.png" alt="手機計算紙分頁，題目已展開，筆色盤在畫布上" />
    </td>
    <td>
      <img src="docs/screenshots/04-mobile-chat.png" alt="手機家教對話分頁，含蘇格拉底式回覆與收合的題目列" />
    </td>
  </tr>
</table>

## 快速導覽

- [簡介與為什麼做 AI 數學家教](#簡介與為什麼做-ai-數學家教)
- [功能重點](#功能重點)
- [線上試用與部署](#線上試用與部署)
- [設定與環境變數](#設定與環境變數)
- [架構與 API 參考](#架構與-api-參考)
- [測試、品質門檻與驗證](#測試品質門檻與驗證)
- [疑難排解與常見問題](#疑難排解與常見問題)
- [開發流程與貢獻](#開發流程與貢獻)
- [安全與隱私](#安全與隱私)
- [路線圖](#路線圖)

## 簡介與為什麼做 AI 數學家教

AI 數學家教是繁體中文的引導式數學練習網頁。學生帶來題目照片，在點點紙上寫步驟，再跟家教對話。平常回合裡，家教每次問下一步，提示詞禁止說出最終答案，也禁止把整題解完。若學生按下「這題不想了」，家教會寫出完整逐步解答，並把題目標成「觀念卡關」。

一般聊天視窗常在學生貼上題目後印出完整解答。這個應用把演算留在計算紙上，並請學生自己走下一步。

| | 一般 AI 聊天 | AI 數學家教 |
| --- | --- | --- |
| 題目輸入 | 在對話裡貼文字或上傳圖片 | 拍照、選檔，或把圖片拖到上傳卡片 |
| 學生作答 | 打字訊息 | 在點點筆記本畫布上手寫，也可再打字追問 |
| 家教回覆 | 常常直接給完整解答 | 一到兩句短句，最後只問一個引導問題；學生放棄時才寫完整解答 |
| 最終答案 | 常常寫出來 | 平常回合、「給我提示」、「舉個例子」都不給。按下「這題不想了」才寫出 |
| 進度 | 聊天紀錄 | 課題貼紙，以及成果徽章：解題中、答對、作答錯誤、觀念卡關 |

Slice 1 已在 `main`。照片匯入、三色畫布、蘇格拉底式 Gemini 引導，以及課題與成果追蹤，今天就能用。之後的切片寫在[路線圖](#路線圖)。

## 功能重點

**照片匯入。** 空白工作區請學生拍下或上傳數學題。卡片接受 JPG、PNG、WebP，最大 5MB。匯入後，頁首出現課題，題目收在「展開題目」後面。

**三色點點畫布。** 計算紙是有裝訂邊的點點紙。學生可用黑色 `#262320`、藍綠 `#1b6b63`、珊瑚紅 `#e05a3a` 書寫，也可擦掉、復原、清除。每一筆保留自己的墨色。

**蘇格拉底式家教。** 「送出算式給老師」會送出計算紙截圖。快捷按鈕可送出「給我提示」、「舉個例子」、「這題不想了」。提示與舉例仍只問一個引導問題，不給最終答案。按下「這題不想了」時，家教會寫出完整逐步解答與最終答案，並把成果標成「觀念卡關」。即時模式預設使用 Gemini `gemini-3.5-flash-lite`，可用 `GEMINI_MODEL` 覆寫。若該模型回傳 HTTP 502、503 或 504，伺服器會重試一次，再改試 `GEMINI_FALLBACK_MODEL`（預設 `gemini-3.8-flash`）。`TUTOR_TEST_MODE=1` 改用固定稿的模擬家教。

**課題與成果追蹤。** 匯入後，頁首顯示課題與「解題中」。之後的家教回合若帶回 `suggestedOutcome`，徽章可改成「答對」、「作答錯誤」或「觀念卡關」。

**桌面與手機工作區。** 在 1440×900，畫布與對話並排。在 390×844，學生在「計算紙」與「家教對話」之間切換。對話分頁仍看得到精簡題目列。

## 線上試用與部署

### 線上試用

目前的部署在 [https://ai-math-tutor-kisekitws-projects.vercel.app](https://ai-math-tutor-kisekitws-projects.vercel.app)。

### 部署到 Vercel

1. 複製 [kisekitw/ai-math-tutor](https://github.com/kisekitw/ai-math-tutor)，或把該倉庫匯入 Vercel。
2. 在 Vercel 專案把 `GEMINI_API_KEY` 加成環境變數。真實金鑰當秘密保存，不要提交進倉庫。
3. 即時家教時不要設定 `TUTOR_TEST_MODE`。只有要模擬家教時才把它設成 `1`。
4. 部署。若之後改了環境變數，再重新部署一次。

App Router 建置指令是 `npm run build`。API 路由在伺服器讀取金鑰。

### 本機開發

需要 Node.js 20.9.0 或更新版本。Next.js 16.5.3 宣告了這個引擎範圍。

```bash
npm install
npx playwright install chromium
cp .env.example .env.local
```

編輯 `.env.local`。即時家教請設定 `GEMINI_API_KEY`。沒有 API 金鑰的本機流程請設定 `TUTOR_TEST_MODE=1`。不要提交 `.env.local`。

```bash
npm run dev
```

開啟 [http://localhost:3000](http://localhost:3000)。

`TUTOR_TEST_MODE=1` 不會呼叫 Gemini。模擬匯入固定回傳課題「一元一次方程式」，以及題目「解方程式：2x + 3 = 11。請寫出計算過程。」

## 設定與環境變數

`src/features/solving-workspace/infrastructure/providers.ts` 讀取下列名稱。本機執行時，把 [`.env.example`](./.env.example) 複製成 `.env.local`。

| 變數 | 型別 | 是否必填 | 預設 | 未設定時的行為 |
| --- | --- | --- | --- | --- |
| `TUTOR_TEST_MODE` | 字串 | 否 | 未設定 | 只有剛好等於 `1` 才選模擬家教。其他值，包括空字串，都會被忽略。 |
| `GEMINI_API_KEY` | 字串 | 即時模式需要 | 未設定 | 讀取時會去掉前後空白。若 `TUTOR_TEST_MODE` 不是 `1`，且金鑰缺少或空白，`/api/problem/import` 與 `/api/tutor/guide` 回傳 HTTP 503，內容是 `尚未設定家教服務。請在伺服器設定 GEMINI_API_KEY，或啟用 TUTOR_TEST_MODE=1。` |
| `GEMINI_MODEL` | 字串 | 否 | `gemini-3.5-flash-lite` | 讀取時會去掉前後空白。空白值會沿用預設模型。 |
| `GEMINI_FALLBACK_MODEL` | 字串 | 否 | `gemini-3.8-flash` | 主模型重試後仍回傳 HTTP 502、503 或 504 時使用。讀取時會去掉前後空白。空白值會沿用預設備援模型。若與 `GEMINI_MODEL` 相同，伺服器不會再打第三次。 |

若 `TUTOR_TEST_MODE=1`，即使設了 `GEMINI_API_KEY`，仍走模擬家教。

[`.env.example`](./.env.example) 也列出 `OPENAI_API_KEY` 與 `ANTHROPIC_API_KEY`。目前 `src/` 底下沒有程式讀這兩個名稱。

Playwright 在 [`playwright.config.ts`](./playwright.config.ts) 設定 `TUTOR_TEST_MODE=1`。這是測試伺服器的值，不是另一套應用設定。

## 架構與 API 參考

瀏覽器工作區呼叫兩條 POST 路由。每條路由先驗證 JSON 內容，再向家教提供者要結果。提供者是模擬家教或 Gemini。用戶端 reducer 保存匯入的題目、對話回合，以及成果徽章。

```mermaid
flowchart LR
  workspace[用戶端工作區] --> importRoute["POST /api/problem/import"]
  workspace --> guideRoute["POST /api/tutor/guide"]
  importRoute --> schema[結構驗證]
  guideRoute --> schema
  schema --> provider{TUTOR_TEST_MODE=1?}
  provider -->|是| mock[模擬家教]
  provider -->|否| gemini[Gemini gemini-3.5-flash-lite]
  mock --> response[蘇格拉底式回合回覆]
  gemini --> response
  response --> reducer[工作區狀態 reducer]
```

### 目錄結構

```text
src/app/                  App Router 頁面與 API 路由
  api/problem/import/     題目圖片匯入
  api/tutor/guide/        蘇格拉底式引導
  layout.tsx              zh-TW 外框與 Noto Sans TC
  page.tsx                掛上 TutorWorkspace
  globals.css             筆記本主題色票
src/features/             依家教能力切分的尖叫架構
  shared/domain/          共用型別與解析
  problem-import/         裁切幾何、匯入結構、裁切畫面
  tutor-settings/         年級、風格、模型設定
  learning-center/        已存題目與列表篩選
  solving-workspace/      reducer、提示詞、提供者、計算紙
e2e/                      Playwright 規格與 problem.png 樣本
.cursor/skills/verify-ai-math-tutor/  瀏覽器驗證技能
docs/assets/              淺色與深色標誌
docs/screenshots/         正式建置的畫面截圖
```

### API 端點

兩條路由都接受 `Content-Type: application/json`。圖片欄位是 data URL。解碼後的圖片位元組最多 5MB（`src/features/shared/domain/image.ts` 的 `MAX_IMAGE_BYTES`）。允許的 MIME 類型是 `image/png`、`image/jpeg`、`image/webp`。

#### `POST /api/problem/import`

請求內容：

```json
{
  "imageDataUrl": "data:image/png;base64,...",
  "mimeType": "image/png"
}
```

成功 `200`：

```json
{
  "problem": {
    "imageDataUrl": "data:image/png;base64,...",
    "mimeType": "image/png",
    "extractedText": "解方程式：2x + 3 = 11。請寫出計算過程。",
    "topic": "一元一次方程式"
  }
}
```

| 狀態碼 | 何時出現 |
| --- | --- |
| 400 | 內容不是 JSON、缺少圖片、data URL 無效、MIME 類型不允許，或圖片超過 5MB |
| 503 | 即時模式沒有 `GEMINI_API_KEY`，且 `TUTOR_TEST_MODE` 不是 `1` |
| 502 | 家教提供者丟出錯誤 |

#### `POST /api/tutor/guide`

請求內容：

```json
{
  "problem": {
    "imageDataUrl": "data:image/png;base64,...",
    "mimeType": "image/png",
    "extractedText": "解方程式：2x + 3 = 11。請寫出計算過程。",
    "topic": "一元一次方程式"
  },
  "turns": [],
  "studentText": "我把計算紙上的步驟送給老師看。",
  "canvasSnapshotDataUrl": "data:image/png;base64,..."
}
```

`canvasSnapshotDataUrl` 可省略。只有在附上計算紙截圖時，`studentText` 才可以是空字串。

成功 `200`：

```json
{
  "guidance": {
    "observation": "看到你的算式了。",
    "hintQuestion": "現在左邊有 2x 和 +3，想讓左邊只留 x，你打算先動哪一個？",
    "nextMicroStep": "",
    "isSolved": false
  }
}
```

`suggestedOutcome` 可以是 `correct`、`incorrect` 或 `conceptStuck`。題目仍在進行時會省略這個欄位。

| 狀態碼 | 何時出現 |
| --- | --- |
| 400 | 內容不是 JSON、題目或回合未通過驗證，或 `studentText` 與計算紙截圖都是空的 |
| 503 | 即時模式沒有 `GEMINI_API_KEY`，且 `TUTOR_TEST_MODE` 不是 `1` |
| 502 | 家教提供者丟出錯誤 |

## 測試、品質門檻與驗證

| 腳本 | 指令 | 做什麼 |
| --- | --- | --- |
| `dev` | `npm run dev` | Next.js 開發伺服器 |
| `build` | `npm run build` | 正式建置 |
| `start` | `npm run start` | 正式伺服器 |
| `lint` | `npm run lint` | ESLint |
| `typecheck` | `npm run typecheck` | `next typegen` 與 `tsc --noEmit` |
| `test` | `npm test` | Vitest 單元測試 |
| `test:e2e` | `npm run test:e2e` | Playwright。設定檔會以 `TUTOR_TEST_MODE=1` 建置並啟動應用 |

第一次請先執行 `npx playwright install chromium`。

可用性門檻寫在 [`e2e/usability-gate.spec.ts`](./e2e/usability-gate.spec.ts)：

| 門檻 | 檢查內容 |
| --- | --- |
| G1 | 桌面 1440×900 與手機 390×844 沒有水平溢出、沒有被裁切的按鈕，點擊目標至少 44×44 |
| G2 | 桌面工作區把畫布與「AI 家教」標題留在 1440×900 視窗內 |
| G3 | 題目細節一開始收合，按「展開題目」才打開 |
| G4 | 只有圖示的工具有 `aria-label` 與 `title`。領域動作保留可見文字 |
| G5 | 展開、收合、切換分頁後，底部墨跡與最新家教回覆仍在畫面內 |

[`e2e/tutor-slice1.spec.ts`](./e2e/tutor-slice1.spec.ts) 涵蓋匯入、手寫，以及不含 `x = 4` 的蘇格拉底式回覆。[`e2e/pen-color.spec.ts`](./e2e/pen-color.spec.ts) 檢查珊瑚紅筆畫在改變尺寸與切換手機分頁後仍在。[`e2e/landing.spec.ts`](./e2e/landing.spec.ts) 檢查空白的 zh-TW 工作區。

瀏覽器驗證技能在 [`.cursor/skills/verify-ai-math-tutor/SKILL.md`](./.cursor/skills/verify-ai-math-tutor/SKILL.md)。以 `TUTOR_TEST_MODE=1` 啟動，匯入 `e2e/fixtures/problem.png`，在「手寫計算紙」書寫，並確認家教回覆有提出問題。

## 疑難排解與常見問題

**匯入或引導回傳 503。** 伺服器既沒有 `TUTOR_TEST_MODE=1`，也沒有非空的 `GEMINI_API_KEY`。設定其中一個值後重啟行程。Next.js 在啟動時讀取 `.env.local`。

**上傳卡片拒收檔案。** 用戶端與 API 接受 JPG、PNG、WebP，最大 5MB。其他類型會顯示 `只支援 JPG、PNG 或 WebP 圖片。` 超過 5MB 會顯示 `圖片不可超過 5MB。`

**`npm run test:e2e` 找不到 Chromium。** 先執行一次 `npx playwright install chromium`，再重跑測試。

**想在不呼叫 Gemini 的情況下測試。** 設定 `TUTOR_TEST_MODE=1`。模擬家教不需要 `GEMINI_API_KEY`。`npm run test:e2e` 已由 Playwright 設好這個值。

**模擬家教不理會上傳的題目文字。** 這是預期行為。模擬匯入固定回傳「一元一次方程式」與「解方程式：2x + 3 = 11。請寫出計算過程。」

## 開發流程與貢獻

代理規則在 [AGENTS.md](./AGENTS.md)。倉庫使用該檔寫明的 pstack 流程：拉取請求用 `poteto-mode`，新功能前先跑 `architect`，修錯誤用 `principle-fix-root-causes`，在真正跑起來的應用上用 `principle-prove-it-works`。

開拉取請求之前：

1. 一次只做一個功能切片。
2. 執行 `npm run lint`、`npm run typecheck`、`npm test`、`npm run test:e2e`。
3. 在跑起來的應用上走完家教流程。編譯通過不算證明。
4. 不要提交 `.env.local` 或真實 API 金鑰。
5. 沒有明確同意，不要合併到 `main`。

## 安全與隱私

`GEMINI_API_KEY` 只在 `src/features/solving-workspace/infrastructure/providers.ts` 讀取。API 路由透過 `src/features/solving-workspace/server.ts` 匯入這個工廠。用戶端元件不讀這把金鑰。

[`.gitignore`](./.gitignore) 忽略 `.env*`，但保留 `.env.example`。不要提交 `.env.local`。

工作區在上傳前檢查 MIME 類型與 5MB 上限。API 路由在 `src/features/shared/domain/image.ts` 與各功能的結構解析再檢查一次。

Slice 1 沒有資料庫，也沒有登入。工作階段活在瀏覽器的 reducer。伺服器不保存學生姓名或其他個人欄位。即時模式下，匯入路由會把題目圖片送給 Gemini，引導路由會把題目圖片與可選的計算紙 PNG 送給 Gemini。

## 路線圖

| 切片 | 狀態 | 範圍 |
| --- | --- | --- |
| 1 | 已完成 | 照片或檔案匯入、三色點點畫布、蘇格拉底式引導、課題與成果徽章 |
| 2 | 尚未做 | 可切換的 AI 模型與家教角色 |
| 3 | 尚未做 | 錯題本與弱點課題分析 |
| 4 | 尚未做 | 家長每日與每週學習報告 |

目前畫面沒有演算照片分析。畫布透過 pointer 事件接受滑鼠、觸控與觸控筆。
