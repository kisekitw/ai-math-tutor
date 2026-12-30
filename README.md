# AI 數學家教

Traditional Chinese math tutor web app. Slice 1 supports problem import, handwriting, and Socratic guidance.

Agent rules live in [AGENTS.md](./AGENTS.md).

## Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env.local
```

Set `GEMINI_API_KEY` in `.env.local` for live tutoring. For local demo or Playwright, set `TUTOR_TEST_MODE=1`. Do not commit `.env.local`.

## Commands

```bash
npm run dev
npm run lint
npm run typecheck
npm run build
npm test
npm run test:e2e
```

## Screenshots

Empty desktop workspace:

![Empty desktop workspace](docs/screenshots/desktop-empty.png)

Active desktop workspace with three ink colors and a highlighted guiding question:

![Active desktop workspace](docs/screenshots/desktop-active.png)

Mobile canvas with the problem expanded:

![Mobile expanded problem and canvas](docs/screenshots/mobile-expanded.png)

Mobile tutor chat with the collapsed problem bar:

![Mobile tutor chat](docs/screenshots/mobile-chat.png)
