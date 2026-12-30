<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ai-math-tutor-logo-dark.svg" />
    <img src="docs/assets/ai-math-tutor-logo.svg" alt="AI Math Tutor" width="280" />
  </picture>
</p>

<p align="center">
  Photograph a math problem, write the steps, and get Socratic hints without the final answer.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5.3-black?logo=nextdotjs&logoColor=white" alt="Next.js 16.5.3" />
  <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=black" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4.3.3" />
</p>

<p align="center">
  English | <a href="./README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  <img src="docs/screenshots/01-desktop-workspace.png" alt="Desktop workspace with an imported problem, three ink colors, and a Socratic tutor reply" width="820" />
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/01-desktop-workspace.png" alt="Desktop workspace after a problem import, three-color handwriting, and a tutor question" />
    </td>
    <td width="50%">
      <img src="docs/screenshots/02-desktop-empty.png" alt="Empty desktop workspace with the photo and file upload card" />
    </td>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/03-mobile-canvas.png" alt="Mobile canvas tab with the problem expanded and the pen palette open" />
    </td>
    <td>
      <img src="docs/screenshots/04-mobile-chat.png" alt="Mobile tutor chat tab with a Socratic reply and the collapsed problem bar" />
    </td>
  </tr>
</table>

## Quick navigation

- [Overview and why AI Math Tutor](#overview-and-why-ai-math-tutor)
- [Feature highlights](#feature-highlights)
- [Try it online and deployment](#try-it-online-and-deployment)
- [Configuration and environment variables](#configuration-and-environment-variables)
- [Architecture and API reference](#architecture-and-api-reference)
- [Testing, quality gates, and verification](#testing-quality-gates-and-verification)
- [Troubleshooting and FAQ](#troubleshooting-and-faq)
- [Development workflow and contributing](#development-workflow-and-contributing)
- [Security and privacy](#security-and-privacy)
- [Roadmap](#roadmap)

## Overview and why AI Math Tutor

AI Math Tutor is a Traditional Chinese web app for guided math practice. A student brings a problem photo, writes on dotted paper, and talks with a tutor that asks the next question. On normal turns the tutor prompt forbids giving the final answer or finishing the problem. If the student taps 這題不想了, the tutor writes the full worked solution and marks the problem 觀念卡關.

Generic chat windows often print a full solution when a student pastes a problem. This app keeps the work on a calculation sheet and asks the student to take the next step.

| | Generic AI chat | AI Math Tutor |
| --- | --- | --- |
| Problem input | Pasted text or an uploaded image in a chat thread | Photo, file picker, or drop on the upload card |
| Student work | Typed messages | Handwriting on a dotted notebook canvas, plus optional typed follow-up |
| Tutor reply | Often a full solution | One or two short sentences and one guiding question, until the student gives up |
| Final answer | Commonly included | Hidden on normal turns, 給我提示, and 舉個例子. Shown after 這題不想了 |
| Progress | Chat history | Topic sticker and an outcome badge: 解題中, 答對, 作答錯誤, or 觀念卡關 |

Slice 1 is on `main`. Photo import, the three-color canvas, Socratic Gemini guidance, and topic and outcome tracking work today. Later slices are listed in [Roadmap](#roadmap).

## Feature highlights

**Photo import.** The empty workspace asks the student to photograph or upload a problem. The card accepts JPG, PNG, and WebP up to 5MB. After import, the topic appears in the header and the problem stays collapsed behind 展開題目.

**Three-color dotted canvas.** The calculation sheet is dotted paper with a notebook margin. The student can draw with black `#262320`, teal `#1b6b63`, or coral `#e05a3a`, then erase, undo, or clear. Each stroke keeps its own ink color.

**Socratic tutor.** 送出算式給老師 sends the canvas snapshot. Quick chips send 給我提示, 舉個例子, or 這題不想了. Hint and example turns highlight one guiding question and hide the final answer. 這題不想了 returns the worked solution, the final answer, and 觀念卡關. Live mode uses Gemini `gemini-3.5-flash-lite` unless `GEMINI_MODEL` is set. If that model returns HTTP 502, 503, or 504, the server retries once, then tries `GEMINI_FALLBACK_MODEL` (default `gemini-3.8-flash`). `TUTOR_TEST_MODE=1` uses a deterministic mock tutor.

**Topic and outcome tracking.** After import, the header shows the topic and 解題中. A later tutor turn can set 答對, 作答錯誤, or 觀念卡關 when the model returns `suggestedOutcome`.

**Desktop and mobile workspace.** At 1440×900 the canvas and chat sit side by side. At 390×844 the student switches between 計算紙 and 家教對話. The compact problem bar stays visible on the chat tab.

## Try it online and deployment

### Live demo

The current deployment is [https://ai-math-tutor-kisekitws-projects.vercel.app](https://ai-math-tutor-kisekitws-projects.vercel.app).

### Deploy to Vercel

1. Fork [kisekitw/ai-math-tutor](https://github.com/kisekitw/ai-math-tutor) or import that repository into Vercel.
2. In the Vercel project, add `GEMINI_API_KEY` as an environment variable. Store the real key as a secret. Do not commit it.
3. Leave `TUTOR_TEST_MODE` unset for live tutoring. Set it to `1` only when you want the mock tutor.
4. Deploy, or redeploy after you change the environment variables.

The App Router build uses `npm run build`. API routes read the key on the server.

### Local development

Node.js 20.9.0 or newer. Next.js 16.5.3 declares that engine range.

```bash
npm install
npx playwright install chromium
cp .env.example .env.local
```

Edit `.env.local`. For live tutoring, set `GEMINI_API_KEY`. For local work without an API key, set `TUTOR_TEST_MODE=1`. Do not commit `.env.local`.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`TUTOR_TEST_MODE=1` skips Gemini. The mock import always returns the topic 一元一次方程式 and the text 解方程式：2x + 3 = 11。請寫出計算過程。

## Configuration and environment variables

`src/features/solving-workspace/infrastructure/providers.ts` reads these names. Copy [`.env.example`](./.env.example) to `.env.local` for local runs.

| Variable | Type | Required | Default | Behavior when unset |
| --- | --- | --- | --- | --- |
| `TUTOR_TEST_MODE` | string | No | unset | Only the exact value `1` selects the mock tutor. Any other value, including empty, is ignored. |
| `GEMINI_API_KEY` | string | Yes for live mode | unset | The value is trimmed. If `TUTOR_TEST_MODE` is not `1` and the key is missing or blank, `/api/problem/import` and `/api/tutor/guide` return HTTP 503 with `尚未設定家教服務。請在伺服器設定 GEMINI_API_KEY，或啟用 TUTOR_TEST_MODE=1。` |
| `GEMINI_MODEL` | string | No | `gemini-3.5-flash-lite` | The value is trimmed. A blank value keeps the default model. |
| `GEMINI_FALLBACK_MODEL` | string | No | `gemini-3.8-flash` | Used after the primary model still returns HTTP 502, 503, or 504 on retry. The value is trimmed. A blank value keeps the default fallback. If it matches `GEMINI_MODEL`, the server does not make a third call. |

If `TUTOR_TEST_MODE=1`, the mock tutor runs even when `GEMINI_API_KEY` is set.

[`.env.example`](./.env.example) also lists `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`. No file under `src/` reads those names today.

Playwright sets `TUTOR_TEST_MODE=1` in [`playwright.config.ts`](./playwright.config.ts). That value is for the test server, not a separate app setting.

## Architecture and API reference

The browser workspace calls two POST routes. Each route validates the JSON body, then asks the tutor provider for a result. The provider is either the mock or Gemini. The client reducer stores the imported problem, the turns, and the outcome badge.

```mermaid
flowchart LR
  workspace[Client workspace] --> importRoute["POST /api/problem/import"]
  workspace --> guideRoute["POST /api/tutor/guide"]
  importRoute --> schema[Schema validation]
  guideRoute --> schema
  schema --> provider{TUTOR_TEST_MODE=1?}
  provider -->|yes| mock[Mock tutor]
  provider -->|no| gemini[Gemini gemini-3.5-flash-lite]
  mock --> response[Socratic turn response]
  gemini --> response
  response --> reducer[Workspace state reducer]
```

### Directory structure

```text
src/app/                  App Router pages and API routes
  api/problem/import/     problem image import
  api/tutor/guide/        Socratic guidance
  layout.tsx              zh-TW shell and Noto Sans TC
  page.tsx                mounts TutorWorkspace
  globals.css             notebook theme tokens
src/features/             screaming architecture by tutoring capability
  shared/domain/          shared types and parsers
  problem-import/         crop geometry, import schema, cropper UI
  tutor-settings/         grade, persona, model settings
  learning-center/        saved sessions and list filters
  solving-workspace/      reducer, prompts, providers, canvas
e2e/                      Playwright specs and problem.png fixture
.cursor/skills/verify-ai-math-tutor/  browser verification skill
docs/assets/              light and dark logos
docs/screenshots/         production UI captures
```

### API endpoints

Both routes accept `Content-Type: application/json`. Image fields are data URLs. Decoded image bytes must be at most 5MB (`MAX_IMAGE_BYTES` in `src/features/shared/domain/image.ts`). Allowed MIME types are `image/png`, `image/jpeg`, and `image/webp`.

#### `POST /api/problem/import`

Request body:

```json
{
  "imageDataUrl": "data:image/png;base64,...",
  "mimeType": "image/png"
}
```

Success `200`:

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

| Status | When |
| --- | --- |
| 400 | Body is not JSON, the image is missing, the data URL is invalid, the MIME type is not allowed, or the image is over 5MB |
| 503 | Live mode has no `GEMINI_API_KEY` and `TUTOR_TEST_MODE` is not `1` |
| 502 | The tutor provider throws |

#### `POST /api/tutor/guide`

Request body:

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

`canvasSnapshotDataUrl` is optional. `studentText` may be empty only when a canvas snapshot is present.

Success `200`:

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

`suggestedOutcome` may be `correct`, `incorrect`, or `conceptStuck`. The field is omitted when the problem is still in progress.

| Status | When |
| --- | --- |
| 400 | Body is not JSON, the problem or turns fail validation, or both `studentText` and the canvas snapshot are empty |
| 503 | Live mode has no `GEMINI_API_KEY` and `TUTOR_TEST_MODE` is not `1` |
| 502 | The tutor provider throws |

## Testing, quality gates, and verification

| Script | Command | What it runs |
| --- | --- | --- |
| `dev` | `npm run dev` | Next.js development server |
| `build` | `npm run build` | Production build |
| `start` | `npm run start` | Production server |
| `lint` | `npm run lint` | ESLint |
| `typecheck` | `npm run typecheck` | `next typegen` and `tsc --noEmit` |
| `test` | `npm test` | Vitest unit tests |
| `test:e2e` | `npm run test:e2e` | Playwright. The config builds and starts the app with `TUTOR_TEST_MODE=1` |

Install Chromium once with `npx playwright install chromium`.

Usability Gate specs live in [`e2e/usability-gate.spec.ts`](./e2e/usability-gate.spec.ts):

| Gate | Check |
| --- | --- |
| G1 | Desktop 1440×900 and mobile 390×844 have no horizontal overflow, no clipped buttons, and tap targets at least 44×44 |
| G2 | The desktop workspace keeps the canvas and the AI 家教 heading in the 1440×900 viewport |
| G3 | Problem detail starts collapsed and opens with 展開題目 |
| G4 | Icon-only tools have `aria-label` and `title`. Domain actions keep visible text |
| G5 | Bottom ink and the latest tutor reply stay in view after expand, collapse, and tab switches |

[`e2e/tutor-slice1.spec.ts`](./e2e/tutor-slice1.spec.ts) covers import, handwriting, and a Socratic reply that does not include `x = 4`. [`e2e/pen-color.spec.ts`](./e2e/pen-color.spec.ts) checks that a coral stroke survives resize and a mobile tab switch. [`e2e/landing.spec.ts`](./e2e/landing.spec.ts) checks the empty zh-TW workspace.

The browser verification skill is [`.cursor/skills/verify-ai-math-tutor/SKILL.md`](./.cursor/skills/verify-ai-math-tutor/SKILL.md). Launch with `TUTOR_TEST_MODE=1`, import `e2e/fixtures/problem.png`, write on 手寫計算紙, and confirm the tutor reply asks a question.

## Troubleshooting and FAQ

**Import or guide returns 503.** The server has neither `TUTOR_TEST_MODE=1` nor a non-empty `GEMINI_API_KEY`. Set one of those values and restart the process. Next.js reads `.env.local` on startup.

**The upload card rejects the file.** The client and the API accept JPG, PNG, and WebP up to 5MB. Other types show `只支援 JPG、PNG 或 WebP 圖片。` Files over 5MB show `圖片不可超過 5MB。`

**`npm run test:e2e` cannot find Chromium.** Run `npx playwright install chromium` once, then rerun the tests.

**You want to test without calling Gemini.** Set `TUTOR_TEST_MODE=1`. The mock tutor does not need `GEMINI_API_KEY`. Playwright already sets this for `npm run test:e2e`.

**The mock tutor ignores the uploaded problem text.** That is expected. Mock import always returns 一元一次方程式 and 解方程式：2x + 3 = 11。請寫出計算過程。

## Development workflow and contributing

Agent rules live in [AGENTS.md](./AGENTS.md). The repo uses the pstack workflow named there: `poteto-mode` for pull requests, `architect` before new features, `principle-fix-root-causes` for bugs, and `principle-prove-it-works` on the running app.

Before you open a pull request:

1. Keep the change inside one feature slice.
2. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run test:e2e`.
3. Drive the tutoring loop on the running app. A passing compile is not proof.
4. Do not commit `.env.local` or real API keys.
5. Do not merge to `main` without explicit approval.

## Security and privacy

`GEMINI_API_KEY` is read only in `src/features/solving-workspace/infrastructure/providers.ts`. The API routes import that factory through `src/features/solving-workspace/server.ts`. Client components do not read the key.

[`.gitignore`](./.gitignore) ignores `.env*` except `.env.example`. Do not commit `.env.local`.

The workspace checks MIME type and the 5MB limit before upload. The API routes run the same checks again in `src/features/shared/domain/image.ts` and the feature schema parsers.

Slice 1 has no database and no login. The session lives in the browser reducer. The server does not store student names or other profile fields. In live mode the import route sends the problem image to Gemini, and the guide route sends the problem image plus an optional canvas PNG.

## Roadmap

| Slice | Status | Scope |
| --- | --- | --- |
| 1 | Shipped | Photo or file import, three-color dotted canvas, Socratic guidance, topic and outcome badges |
| 2 | Upcoming | Switchable AI models and tutor personas |
| 3 | Upcoming | Mistake notebook with weak-topic analysis |
| 4 | Upcoming | Parent daily and weekly learning reports |

Work-photo analysis is not in the current UI. The canvas accepts pointer, touch, and stylus input through pointer events.
