# AI 數學家教

Traditional Chinese math tutor web app. The current build is a landing page shell.

Agent rules live in [AGENTS.md](./AGENTS.md).

## Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env.local
```

Fill `.env.local` with local keys when AI providers are wired. Do not commit that file.

## Commands

```bash
npm run dev
npm run lint
npm run typecheck
npm run build
npm test
npm run test:e2e
```
