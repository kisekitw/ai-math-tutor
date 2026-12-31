# Fullscreen problem peek

A student can see the imported problem while writing on the fullscreen scratch canvas. Phone uses a floating `📄 題目` button. Desktop and tablet landscape use a small thumbnail. The problem card floats over the sheet and does not move the canvas.

## Sub-features

- `phone-fab` shows a round `📄 題目` button at the bottom-right of the 390×844 fullscreen canvas, with no thumbnail in the toolbar.
- `desktop-thumbnail` shows a small `題目縮圖` at the top-left of the wide fullscreen view.
- `problem-card` opens a readable card over the sheet. Tap again or tap outside to close. Press-and-hold the phone button peeks.
- `phone-toolbar` keeps the phone fullscreen tools on one row and moves `清除` and `適合畫面` into `⋯`.

## How to get to it (user POV)

- Import a problem, then choose `全螢幕`.
- On a 390×844 phone, tap `📄 題目` to open the card. Hold the same button to peek, then release to hide.
- On a 1280×800 desktop, tap `題目縮圖`.
- On phone, open `⋯` for `清除`, `適合畫面`, and `新增計算紙頁`.

## Driving it with Playwright

Preconditions:

- A problem is already imported. Prefer `e2e/fixtures/elementary-worksheet.jpg` cropped to one problem.
- Phone checks use 390×844 with touch. Desktop checks use 1280×800.

- **Phone closed.** Choose `全螢幕`. Confirm one toolbar row, no `題目縮圖`, and a round `📄 題目` button at the bottom-right. Confirm no horizontal overflow and 44px tap targets.
- **Phone card.** Tap `📄 題目`. The card covers about half the screen, shows the problem image, and does not change the canvas box. Tap the button again, or tap outside, to close.
- **Peek.** Hold `📄 題目` for about 500ms. The card is visible while held and hides on release.
- **Card ink.** With the card open, drag on the card. The canvas stroke count does not increase.
- **Preserve view.** Zoom, write, pan, open the card, then close it. Strokes and `data-scale` / offsets stay the same, and writing still works.
- **Phone overflow.** `清除` and `適合畫面` are absent from the toolbar until `⋯` opens.
- **Desktop.** `題目縮圖` sits at the top-left. `清除` and `適合畫面` stay on the desktop toolbar. There is no `📄 題目` button.

## Gotchas

- The fullscreen pane is `position: fixed; inset: 0`. The problem card must overlay the sheet. It must not resize the canvas.
- Phone fullscreen moves `新增計算紙頁` into `⋯` so the one-row toolbar fits at 390px.
- `TUTOR_TEST_MODE=1` still returns the mock extracted text `解方程式：2x + 3 = 11。請寫出計算過程。` even when the cropped worksheet image is a different problem. Proof is the visible cropped image on the card.
