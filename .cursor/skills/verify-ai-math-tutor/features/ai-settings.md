# AI settings, personas, models, and math-focus guardrail

A student sets grade, guidance strength, tutor persona, and model. A newly imported problem opens with a persona greeting. Off-topic chat is steered back to the math problem.

## Sub-features

- `settings-dialog` opens from `AI 設定` on the learning center and the solving view.
- `settings-persist` restores grade, guidance mode, persona, and model after reload.
- `persona-greeting` seeds the first tutor turn from the selected persona and problem topic.
- `inline-switcher` changes persona, and model when more than one model is available, from the solving pane.
- `math-focus-guardrail` declines off-topic chatter and stays on the current problem.

## How to get to it (user POV)

- Open `/` and choose `AI 設定`.
- Change `年級`, `引導強度`, `AI 聊天風格`, and `AI 模型`.
- Import a problem and read the opening greeting.
- On the solving view, use the compact persona and model switchers in the `AI 家教` pane.
- Type an off-topic message such as `你喜歡看什麼動漫？` and choose `送出`.

## Driving it with Playwright

Preconditions:

- App is healthy at `http://127.0.0.1:3000`.
- `TUTOR_TEST_MODE=1`, so `/api/models` returns `Gemini 3.5 Flash-Lite`, `ChatGPT (GPT-4o)`, and `Claude Sonnet`.

- **Open settings.** Choose `AI 設定`. The dialog shows `年級`, `標準模式`, `挑戰模式`, the four persona cards, and the three mock models.
- **Change and persist.** Choose `國中一年級`, `挑戰模式`, `開心果同學`, and `ChatGPT (GPT-4o)`. Close, reload, reopen `AI 設定`, and confirm the same choices.
- **Greeting.** Import `e2e/fixtures/problem.png`. The tutor pane shows `我是開心果同學` and the topic `一元一次方程式`, without `x = 4`.
- **Guardrail.** Send `你喜歡看什麼動漫？`. The reply includes `這題先專心算數學`, stays on `解題中`, and hides `x = 4`.
- **Inline switch.** Change `AI 聊天風格` to `讀書會夥伴` and `AI 模型` to `Claude Sonnet`. Choose `給我提示`. The reply still hides `x = 4`.

## Gotchas

- `AI 設定` is in the top header on every view, including the empty workspace.
- The model switcher appears only when `/api/models` returns more than one model.
- Opening greetings must not contain `？`, or the mobile chat usability check that counts guiding questions will fail.
- On a 390×844 screen, open `家教對話` before checking the inline switcher and the guardrail reply.
