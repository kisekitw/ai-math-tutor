---
name: verify-ai-math-tutor
description: Drive the AI 數學家教 web app in a browser, import a math problem, write on the canvas, and capture Socratic tutor proof. Use when verifying Slice 1 tutoring behavior.
---

# Verify AI 數學家教

## Launch

From the repo root:

```bash
npm install
npx playwright install chromium
TUTOR_TEST_MODE=1 npm run build
TUTOR_TEST_MODE=1 npm run start
```

Ready when `http://127.0.0.1:3000/` returns the empty workspace heading `拍下或上傳數學題`.

`TUTOR_TEST_MODE=1` selects the deterministic mock tutor. Do not set a real `GEMINI_API_KEY` for this verification path.

Teardown: stop the `next start` process this run launched. Do not kill unrelated Node processes.

## Doctor

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/
curl -s -X POST http://127.0.0.1:3000/api/problem/import -H "Content-Type: application/json" -d "{}"
```

The home page must return `200`. The empty import POST must return `400` with a Traditional Chinese error, not `503`. A `503` means `TUTOR_TEST_MODE` is not `1`.

## Drive

Use Playwright against `http://127.0.0.1:3000/`. Prefer roles and accessible names.

```bash
npx playwright test e2e/tutor-slice1.spec.ts e2e/usability-gate.spec.ts e2e/pen-color.spec.ts
```

Manual journey:

1. Open `/`.
2. Upload `e2e/fixtures/problem.png` through the hidden file input `problem-file-input`, or choose `選擇圖片`.
3. Confirm topic `一元一次方程式` and badge `解題中`.
4. Confirm `展開題目` is visible and the problem image is hidden.
5. Draw on `手寫計算紙`. Optionally choose `珊瑚紅筆` and confirm the stroke is coral.
6. Choose `送出算式給老師`.
7. Confirm the tutor reply affirms the student and asks a highlighted guiding question, and does not include `x = 4`.
8. Choose `給我提示` and `舉個例子`. Confirm those replies still hide `x = 4`.
9. Choose `這題不想了`. Confirm the reply shows the worked steps, `x = 4`, and the badge `觀念卡關`.

## Evidence

Save screenshots of the empty desktop workspace, active desktop workspace, mobile canvas, and mobile chat. Save the Slice 1 Playwright video. Proof is the visible tutor reply and outcome badge, not a network log alone.

## Cleanup

Stop the verification server. Keep screenshots and videos. Do not delete `e2e/fixtures/problem.png`.

## Helpers

There is no extra control binary. Playwright specs in `e2e/` are the harness.
