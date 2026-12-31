# Scratchpad pages, timer, typed answers, and work photos

A student can keep up to 6 scratchpad pages, zoom the current page, see a problem timer, type an answer, or upload a paper-work photo.

## Sub-features

- `scratchpad-pages` adds, switches, and keeps ink on each page, with a 6-page cap.
- `scratchpad-zoom` opens an enlarged preview of the current page.
- `problem-timer` shows `本題 MM:SS` and keeps the elapsed seconds after reload.
- `typed-answer` accepts a bottom answer such as `x = 4`.
- `work-photo` accepts a PNG, JPEG, or WebP paper-work photo up to 5MB.

## How to get to it (user POV)

- Import a problem. The solving header shows `本題 MM:SS`.
- Use page pills `1`..`N`, `+`, and `放大檢視` above the canvas.
- Type in `輸入答案`, or choose `紙本算式` to attach a photo.
- Choose `送出算式給老師` when any of canvas ink, typed answer, or work photo is present.

## Driving it with Playwright

Preconditions:

- A problem is already imported.
- Desktop viewport is 1440×900 unless the check is mobile.

- **Pages.** Draw on page 1, choose `新增計算紙頁`, confirm page 2 is blank, switch back, and confirm page 1 ink remains.
- **Cap.** Add pages until 6. `新增計算紙頁` is disabled and `最多 6 頁計算紙` is visible.
- **Zoom.** Choose `放大檢視`. The preview dialog opens. Choose `關閉` to return to the canvas.
- **Timer.** `本題 MM:SS` increases. Reload, reopen the problem from `學習中心`, and confirm the timer does not reset to `00:00`.
- **Typed answer.** Fill `輸入答案` with `x = 4` and choose `送出算式給老師`. A tutor reply appears.
- **Work photo.** Upload `e2e/fixtures/problem.png` through `work-photo-input`. The preview thumbnail appears and submit still works. A non-image file shows `只支援 JPG、PNG 或 WebP 圖片。`
- **Empty submit.** Choose `送出算式給老師` with no ink, answer, or photo. The page shows `請先在計算紙寫下算式、輸入答案，或上傳紙本算式照片。` and does not call `/api/tutor/guide`.

## Gotchas

- Page pills use `aria-label` `第 N 頁計算紙`. The add button uses `新增計算紙頁`.
- On a 390×844 screen, keep the page bar, timer, answer input, and `送出算式給老師` on screen with no horizontal overflow.
- Only pages with ink are sent as canvas snapshots.
