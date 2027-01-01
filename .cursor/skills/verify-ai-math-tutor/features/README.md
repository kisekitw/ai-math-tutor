# AI 數學家教 verification map

This directory is the maintained source for verifying user-facing Slice 1, Slice 2, Slice 2B, Slice 2C, Slice 3, Slice 4A, and Slice 4A.1 behavior.

## Baseline preconditions

- Launch the app at `http://127.0.0.1:3000` with `TUTOR_TEST_MODE=1`.
- Use `e2e/fixtures/problem.png` as the default problem image.
- Use `e2e/fixtures/elementary-worksheet.jpg` for the real two-column worksheet crop journey.
- Start from the empty workspace unless a feature file says otherwise.

## Driving conventions

- Prefer ARIA roles and accessible names.
- Drive the UI with Playwright.
- Keep Traditional Chinese labels unchanged.

## Proof and skip reporting

- Capture the user action and the resulting screen.
- Do not treat a passing compile as proof of the tutoring loop.

## Features

- [Import a problem](./import-problem.md) covers photo or file import, the cropper, and the collapsed problem bar.
- [Import a problem from a phone](./phone-upload.md) covers the QR dialog, short code, manual refresh, album multi-select, close and resume prompts, and expired-session errors.
- [Split exam photos into single problems](./split-problems.md) covers manual crop across a photo batch, auto split, cross-page joins, merge and split correction, and re-split after a later photo.
- [Handwrite and ask the tutor](./socratic-guidance.md) covers the canvas, Socratic reply, and outcome badge.
- [Learning center, cropper, and problem switcher](./learning-center.md) covers homework or exam tags, saved problems, and switching.
- [AI settings, personas, models, and math-focus guardrail](./ai-settings.md) covers grade, guidance mode, persona, model switching, opening greetings, and off-topic chat.
- [Scratchpad pages, timer, typed answers, and work photos](./work-tools.md) covers the 6-page scratchpad, writable fullscreen zoom and pan, problem timer, bottom answer bar, and paper work-photo upload.
- [Fullscreen problem peek](./fullscreen-problem.md) covers seeing the imported problem while writing on the fullscreen canvas.
