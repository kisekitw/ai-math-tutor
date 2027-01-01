# Split exam photos into single problems

A student who received one or more phone photos can crop one problem by hand, including a problem split across photos, or auto-split the whole batch into single problems.

## Sub-features

- `split-choice` shows `自己框題` and `全部自動拆成單題` after refresh.
- `auto-split` processes every photo in the batch, orders pages, and lists problems by question number.
- `cross-page-join` keeps a question that continues on the next page or column as one problem image.
- `split-correct` lets the student `合併上一題` or `拆開`.
- `manual-batch-crop` switches photos on the crop screen and can `➕ 接續框選` another region.
- `missing-continuation` marks a cut-off question `可能還沒拍到圖`.
- `batch-resplit` re-splits the whole batch when a later photo arrives and keeps started progress.

## How to get to it (user POV)

- Open `/` on a computer and choose `用手機拍照`.
- Upload exam photos from the phone, then press `🔄 重新整理`.
- Choose `自己框題` or `全部自動拆成單題`.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`.
- Use two browser contexts: desktop 1280×800 and phone 390×844 with touch.
- Exam pages are `e2e/fixtures/exam-page4.jpg` and `e2e/fixtures/exam-page5.jpg`, the real worksheet photos for questions 28-35 and 36-40.

- **See the choice.** Upload page 5 then page 4, refresh, and confirm `自己框題` and `全部自動拆成單題`.
- **Auto split.** Choose `全部自動拆成單題`. The list includes Q35, Q38, and Q39. Q35 shows the page 4 sentence and the page 5 figure. Q38 shows `相差多少平方公` and `分？`.
- **Correct.** Choose `合併上一題` or `拆開` and confirm the list count changes.
- **Manual crop.** Choose `自己框題`, switch to the other photo, and confirm the crop heading stays. Choose `➕ 接續框選`, crop a second region, then `完成`.
- **Cut-off.** Upload only page 4, auto split, and confirm Q35 shows `可能還沒拍到圖`.
- **Later photo.** Start Q35, upload page 5, refresh, and confirm the started answer remains and the figure is added.

## Gotchas

- The repo stores the real page 1-5 worksheet photos under `e2e/fixtures/exam-page1.jpg` through `exam-page5.jpg`.
- Phone upload compresses photos to JPEG. The test-mode mock recognizes those real pages by original or compressed size. Production split uses the configured vision model.
- Choosing a photo must not close the upload session. Photos are deleted only on `關閉` or after 1 hour.
- A single-problem file upload still goes straight to `框選這一題`.
