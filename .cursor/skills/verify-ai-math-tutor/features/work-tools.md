# Scratchpad pages, timer, typed answers, and work photos

A student can keep up to 6 bounded scratchpad pages, open a writable fullscreen canvas with zoom and pan, see a problem timer, type an answer, or upload a paper-work photo.

## Sub-features

- `scratchpad-pages` adds, switches, and keeps ink on each page, with a 6-page cap.
- `scratchpad-fullscreen` opens a writable fullscreen sheet with Miro-style zoom and pan, then returns with strokes preserved.
- `problem-timer` shows `本題 MM:SS` and keeps the elapsed seconds after reload.
- `typed-answer` accepts a bottom answer such as `x = 4`.
- `work-photo` accepts a PNG, JPEG, or WebP paper-work photo up to 5MB.

## How to get to it (user POV)

- Import a problem. The solving header shows `本題 MM:SS`.
- Use page pills `1`..`N`, `+`, and `全螢幕` above the canvas.
- In fullscreen, write on the sheet, pinch or Ctrl+wheel to zoom, and choose `適合畫面` to see the whole page. Choose `返回` to leave fullscreen. On phone, `清除` and `適合畫面` live in `⋯`.
- On a touch-only phone, one finger draws. Two fingers pan and pinch. `✋ 抓手` makes one finger pan.
- To reread the problem in fullscreen, use `📄 題目` on phone or `題目縮圖` on desktop. See [Fullscreen problem peek](./fullscreen-problem.md).
- Type in `輸入答案`, or choose `紙本算式` to attach a photo.
- Choose `送出算式給老師` when any of canvas ink, typed answer, or work photo is present. The tutor always receives the whole page, even if the current view is zoomed or panned.

## Driving it with Playwright

Preconditions:

- A problem is already imported.
- Desktop viewport is 1440×900 unless the check is mobile.

- **Pages.** Draw on page 1, choose `新增計算紙頁`, confirm page 2 is blank, switch back, and confirm page 1 ink remains.
- **Cap.** Add pages until 6. `新增計算紙頁` is disabled and `最多 6 頁計算紙` is visible.
- **Fullscreen.** Draw a stroke, choose `全螢幕`, and confirm the canvas fills the viewport while colors, eraser, and page pills stay available. Choose `返回` and confirm the two-column layout and the stroke.
- **Fit.** In fullscreen, zoom to about 200%, write a line, choose `適合畫面`, and confirm the whole sheet and the line are visible.
- **Gestures.** A pen draws. After a pen is seen, a finger pans. On a 390×844 touch screen, one finger draws, two fingers pan and pinch, and `✋ 抓手` makes one finger pan.
- **Desktop wheel.** Wheel pans. Ctrl or Command plus wheel zooms. The mouse still draws.
- **Whole-page submit.** Zoom and pan so a stroke leaves the viewport, return, and submit. The PNG sent to the tutor is the whole 720×960 sheet and still contains that stroke.
- **Timer.** `本題 MM:SS` increases. Reload, reopen the problem from `學習中心`, and confirm the timer does not reset to `00:00`.
- **Typed answer.** Fill `輸入答案` with `x = 4` and choose `送出算式給老師`. A tutor reply appears.
- **Work photo.** Upload `e2e/fixtures/problem.png` through `work-photo-input`. The preview thumbnail appears and submit still works. A non-image file shows `只支援 JPG、PNG 或 WebP 圖片。`
- **Empty submit.** Choose `送出算式給老師` with no ink, answer, or photo. The page shows `請先在計算紙寫下算式、輸入答案，或上傳紙本算式照片。` and does not call `/api/tutor/guide`.

## Gotchas

- Page pills use `aria-label` `第 N 頁計算紙`. The add button uses `新增計算紙頁`. Fullscreen uses `全螢幕` and `返回`.
- On a 390×844 screen, keep the page bar, timer, answer input, and `送出算式給老師` on screen with no horizontal overflow.
- Only pages with ink are sent as canvas snapshots. Those snapshots are rendered from sheet coordinates, not from the current zoom window.
- Gesture checks may dispatch pointer events. Palm rejection uses a touch whose contact width or height is at least 140px. iPhone finger contacts commonly report width and height from about 21px to 105px.
