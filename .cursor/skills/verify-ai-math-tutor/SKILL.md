---
name: verify-ai-math-tutor
description: Drive the AI 數學家教 web app in a browser, crop and import a math problem, write on the canvas, change AI settings, and capture Socratic tutor proof. Use when verifying Slice 1, Slice 2, Slice 2B, Slice 2C, Slice 3, Slice 4A, or Slice 4A.1 tutoring behavior.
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

`TUTOR_TEST_MODE=1` selects the deterministic mock tutor and three mock models. Do not set a real `GEMINI_API_KEY` for this verification path.

Teardown: stop the `next start` process this run launched. Do not kill unrelated Node processes.

## Doctor

```bash
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/
curl -s -X POST http://127.0.0.1:3000/api/problem/import -H "Content-Type: application/json" -d "{}"
curl -s http://127.0.0.1:3000/api/models
```

The home page must return `200`. The empty import POST must return `400` with a Traditional Chinese error, not `503`. A `503` means `TUTOR_TEST_MODE` is not `1`. `/api/models` must return `mock-gemini`, `mock-openai`, and `mock-anthropic`, and must not include API keys.

## Drive

Use Playwright against `http://127.0.0.1:3000/`. Prefer roles and accessible names.

```bash
npx playwright test e2e/tutor-slice1.spec.ts e2e/tutor-slice2.spec.ts e2e/tutor-journey.spec.ts e2e/usability-gate.spec.ts e2e/pen-color.spec.ts
npm run test:bdd
```

When the change followed the BDD commit order, also run `npm run verify:spec-lock -- <SPEC_SHA>` and `npm run verify:red-steps -- <SPEC_SHA> <STEPS_SHA>`. Spec-lock fails if any `.feature` file changed after the spec commit. Red-steps fails unless `STEPS_SHA` is a descendant of `SPEC_SHA`, the diff only changes `e2e/steps/**` and `e2e/support/**`, and at least one scenario from the spec commit fails as an assertion. Missing steps, compile errors, webServer failures, and timeout-only runs are not red.

Manual journey:

1. Open `/`.
2. Choose `AI 設定`. Change `年級` from `國小六年級` to `國中一年級`, choose `挑戰模式`, `開心果同學`, and `ChatGPT (GPT-4o)`. Close the dialog, reload `/`, and confirm those choices persist.
3. Upload `e2e/fixtures/problem.png` or `e2e/fixtures/elementary-worksheet.jpg` through the hidden file input `problem-file-input`, or choose `選擇圖片`.
4. Confirm the cropper heading `框選這一題`. Choose `試卷`, then `框選這題並開始` or `直接用整張`. For the worksheet photo, drag the four corner handles so the box covers one problem, such as problem 8.
5. Confirm topic `一元一次方程式` and badge `解題中`.
6. Confirm the tutor pane shows a persona opening greeting for the imported topic, and that the reply does not include `x = 4`.
7. Confirm `展開題目` is visible and the problem image is hidden.
8. Draw on `手寫計算紙`. Optionally choose `珊瑚紅筆` and confirm the stroke is coral.
9. Choose `送出算式給老師`.
10. Confirm the tutor reply affirms the student and asks a highlighted guiding question, and does not include `x = 4`.
11. Type `你喜歡看什麼動漫？` and choose `送出`. Confirm the tutor declines the off-topic chat, stays on the math problem, and still hides `x = 4`.
12. Switch `AI 聊天風格` and `AI 模型` from the solving pane. Confirm the next tutor reply still hides `x = 4`.
13. Choose `給我提示` and `舉個例子`. Confirm those replies still hide `x = 4`.
14. Choose `這題不想了`. Confirm the reply shows the worked steps, `x = 4`, and the badge `觀念卡關`.
15. Choose `← 學習中心`. Confirm the saved card shows `試卷` or `作業`.
16. Import a second problem. Confirm `<` `第 2 / 2 題` `>`. Switch back and confirm the first problem keeps its turns and a clean canvas.
17. Reload `/`. Confirm `學習中心` still lists the saved problems.
18. Reopen the problem. Confirm `本題 MM:SS` is visible, add a second scratchpad page with `+`, switch back, and confirm page 1 ink remains.
19. Choose `全螢幕`. Confirm the canvas fills the viewport and the color, eraser, and page controls stay available. Zoom with Ctrl+wheel, choose `適合畫面`, then `返回`. Confirm the two-column layout returns and the stroke remains. Type an answer in `輸入答案` or attach a `紙本算式` photo, then choose `送出算式給老師`. Confirm a tutor reply. Submit with no ink, answer, or photo and confirm the Traditional Chinese empty-work hint.
20. On a 390×844 phone, choose `全螢幕`. Confirm a one-row toolbar, a round `📄 題目` button, and no problem thumbnail. Tap `📄 題目` and confirm the cropped problem card floats over the sheet. Open `⋯` and confirm `清除` and `適合畫面`. On 1280×800, choose `全螢幕` and confirm `題目縮圖` at the top-left, then open the card from that thumbnail.
21. On a 1280×800 desktop, choose `用手機拍照`. Confirm the QR dialog, 6-character short code, `10 分鐘內有效`, and `🔄 重新整理`. Press refresh before any upload and confirm `還沒收到照片，傳好後再按一次`. In a second 390×844 touch context, open the QR upload path, send `e2e/fixtures/elementary-worksheet.jpg` from `phone-camera-input` or several photos from `phone-album-input`, and confirm `已傳到電腦 ✓，請回電腦按 🔄 重新整理`. Confirm the desktop still has no thumbnail, press `🔄 重新整理`, pick one photo, and confirm `框選這一題`. Upload without refreshing, choose `關閉`, and confirm the unfetched-photo prompt. Reload without `關閉` and confirm the resume prompt. Expire the session with `POST /api/phone-upload/test/expire`, confirm the phone expired message, and confirm the desktop can still refresh the earlier photo. Keep `TUTOR_TEST_MODE=1` so the fake relay store is used.
22. For Slice 2C, upload `e2e/fixtures/exam-page5.jpg` then `e2e/fixtures/exam-page4.jpg` from the phone, refresh, and confirm `自己框題` and `全部自動拆成單題`. Choose auto split and confirm Q35 includes the page 4 text and the page 5 figure, and Q38 includes both column pieces. Use `合併上一題` and `拆開`. Choose `自己框題`, switch photos without losing the batch, then `➕ 接續框選` and `完成` to join two regions. Upload only page 4 and confirm Q35 shows `可能還沒拍到圖`. Start that problem, upload page 5, refresh, and confirm the started answer remains while the missing figure is added.

## Evidence

Save screenshots of the cropper on desktop and mobile, the learning center with two saved problems, the mobile problem switcher, the AI settings dialog on desktop and mobile, and the solving view with the inline persona and model switcher plus the guardrail reply. For Slice 4A, save the multi-page scratchpad with the timer and answer bar, the desktop fullscreen canvas zoomed near 200% with handwriting, the 390×844 fullscreen canvas with `✋ 抓手`, the same mobile page after `適合畫面`, the work-photo preview, and the exported whole-page PNG sent to the tutor. For Slice 4A.1, save the phone fullscreen closed state with the one-row toolbar and `📄 題目` button, the phone problem card over the sheet, the phone `⋯` menu, the desktop fullscreen thumbnail, the desktop problem card, and the phone sheet after closing the card with strokes and zoom preserved. For Slice 2B, save the desktop QR dialog with `🔄 重新整理` and the empty refresh message, the phone multi-select of 3 photos, the phone sent message, the desktop after refresh with 3 thumbnails, the close prompt with unfetched photos, the resume prompt after reopening the page, and the expired QR on the phone while the desktop can still fetch. For Slice 2C, save the choice between `自己框題` and `全部自動拆成單題`, the auto-split list with joined Q35 and Q38, a merge or split correction, manual crop photo switching, two regions joined by `接續框選`, a cut-off Q35 marked `可能還沒拍到圖`, and a later page 5 refresh that keeps started progress. For the real worksheet, save the cropper framing one problem, the `試卷` card, and the expanded cropped problem. Save the Slice 1, Slice 2, and Slice 3 Playwright videos. Proof is the visible tutor reply, outcome badge, cropper, learning center list, persisted settings, opening greeting, guardrail reply, timer, scratchpad pages, fullscreen handwriting, the fullscreen problem card, the phone-to-computer photo handoff, and the split-problem list, not a network log alone.

## Cleanup

Stop the verification server. Keep screenshots and videos. Do not delete `e2e/fixtures/problem.png` or `e2e/fixtures/elementary-worksheet.jpg`.

## Helpers

There is no extra control binary. Playwright specs in `e2e/` are the harness. Shared import helpers live in `e2e/helpers.ts`.
