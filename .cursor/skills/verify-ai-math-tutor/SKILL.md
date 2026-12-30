---
name: verify-ai-math-tutor
description: Drive the AI 數學家教 web app in a browser, crop and import a math problem, write on the canvas, switch saved problems, and capture Socratic tutor proof. Use when verifying Slice 1 or Slice 2 tutoring behavior.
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
npx playwright test e2e/tutor-slice1.spec.ts e2e/tutor-slice2.spec.ts e2e/tutor-journey.spec.ts e2e/usability-gate.spec.ts e2e/pen-color.spec.ts
```

Manual journey:

1. Open `/`.
2. Upload `e2e/fixtures/problem.png` or `e2e/fixtures/elementary-worksheet.jpg` through the hidden file input `problem-file-input`, or choose `選擇圖片`.
3. Confirm the cropper heading `框選這一題`. Choose `試卷`, then `框選這題並開始` or `直接用整張`. For the worksheet photo, drag the four corner handles so the box covers one problem, such as problem 8.
4. Confirm topic `一元一次方程式` and badge `解題中`.
5. Confirm `展開題目` is visible and the problem image is hidden.
6. Draw on `手寫計算紙`. Optionally choose `珊瑚紅筆` and confirm the stroke is coral.
7. Choose `送出算式給老師`.
8. Confirm the tutor reply affirms the student and asks a highlighted guiding question, and does not include `x = 4`.
9. Choose `給我提示` and `舉個例子`. Confirm those replies still hide `x = 4`.
10. Choose `這題不想了`. Confirm the reply shows the worked steps, `x = 4`, and the badge `觀念卡關`.
11. Choose `← 學習中心`. Confirm the saved card shows `試卷` or `作業`.
12. Import a second problem. Confirm `<` `第 2 / 2 題` `>`. Switch back and confirm the first problem keeps its turns and a clean canvas.
13. Reload `/`. Confirm `學習中心` still lists the saved problems.

## Evidence

Save screenshots of the cropper on desktop and mobile, the learning center with two saved problems, and the mobile problem switcher. For the real worksheet, save the cropper framing one problem, the `試卷` card, and the expanded cropped problem. Save the Slice 1 and Slice 2 Playwright videos. Proof is the visible tutor reply, outcome badge, cropper, and learning center list, not a network log alone.

## Cleanup

Stop the verification server. Keep screenshots and videos. Do not delete `e2e/fixtures/problem.png` or `e2e/fixtures/elementary-worksheet.jpg`.

## Helpers

There is no extra control binary. Playwright specs in `e2e/` are the harness. Shared import helpers live in `e2e/helpers.ts`.
