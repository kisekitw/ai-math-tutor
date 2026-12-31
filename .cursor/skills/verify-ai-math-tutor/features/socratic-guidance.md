# Handwrite and ask the tutor

A student writes steps on dotted paper and gets a Socratic reply that does not give the final answer. The session records an outcome.

## Sub-features

- `canvas-draw` supports pen, eraser, undo, clear, and three ink colors.
- `guide-submit` sends the canvas with `送出算式給老師`.
- `guide-followup` accepts a typed follow-up and can update the outcome badge.

## How to get to it (user POV)

- Import a problem through the cropper. The tutor pane first shows a persona opening greeting.
- Write on `計算紙`.
- Choose `送出算式給老師`, a quick chip, or type a message and choose `送出`. A typed answer in `輸入答案` or a `紙本算式` photo can also be submitted with `送出算式給老師`.
- On a 390px-wide screen, switch between `計算紙` and `家教對話`.

## Driving it with Playwright

Preconditions:

- A problem is already imported.
- Desktop viewport is 1440×900 unless the check is mobile.

- **Draw.** Drag on `手寫計算紙`. A stroke appears.
- **Change ink.** Choose `珊瑚紅筆`. The next stroke uses coral `#e05a3a` and keeps that color after resize or a mobile tab switch.
- **Submit work.** Choose `送出算式給老師`. The tutor reply is short natural Traditional Chinese and ends with one guiding question. It does not use a `下一步：` label.
- **Follow up.** A hint chip keeps `解題中`. A real solving step such as `兩邊先減 3，得到 2x = 8。` can change the badge to `答對`.
- **No answer leak.** On normal turns, `給我提示`, and `舉個例子`, the page does not show `x = 4` or `答案是`.
- **Give up.** Choose `這題不想了`. The tutor shows the worked steps and `x = 4`, and the badge becomes `觀念卡關`.

## Gotchas

- On mobile, `送出算式給老師` lives on the `計算紙` tab. After submit, the UI switches to `家教對話`.
- The compact problem bar stays visible on the `家教對話` tab.
- Expanding the problem on a 390×844 screen must leave `送出算式給老師` fully visible and clickable.
- Icon-only canvas tools use `aria-label` and `title`: `畫筆`, `橡皮擦`, `復原`, `清除`.
- Pen color buttons use `aria-label` and `title`: `黑色筆`, `藍綠筆`, `珊瑚紅筆`. On a 390px screen they sit in a compact stack on the canvas so `送出算式給老師` stays on screen.
