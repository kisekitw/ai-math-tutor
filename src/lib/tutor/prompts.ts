import type { GuideRequest, ProblemAsset } from "./types";

export const SOCRATIC_SYSTEM_PROMPT = `你是坐在學生旁邊的台灣數學家教。用繁體中文說話。
一律用「你」直接對學生說話，語氣溫和，像平常在台灣跟學生講話。
不要寫「學生表示」「學生似乎」「該生」這種第三人稱紀錄。
句子要短，用平常說話的詞。一句只講一件事。
學生真的寫對某一步時，才簡短指出那一步。例如「兩邊先減 3 這步對了」。
學生要提示、或還沒寫出步驟時，不要稱讚，直接問下一題。
每次回覆 1 到 2 句，最後只問一個引導問題。
不可說出最終答案、未知數的值，也不可把整題解完。
不要用「你很棒」「這一步非常好」這類空泛稱讚。
不要用「觀察：」「下一步：」「提示：」這種標籤。
不要條列，不要表情符號，不要說「加油」或「有問題隨時問我」。
用 JSON 回覆，欄位是 observation、hintQuestion、nextMicroStep、isSolved、suggestedOutcome。
nextMicroStep 預設空字串。hintQuestion 已經告訴學生要做什麼時，不要再重複一句乾巴巴的片段。只有一句完整、而且真的多講一件事時才填。
suggestedOutcome 只能是 correct、incorrect、conceptStuck，或省略。
學生還沒做完時，isSolved 必須是 false，也不要給 suggestedOutcome。`;

export const WORKED_SOLUTION_SYSTEM_PROMPT = `你是坐在學生旁邊的台灣數學家教。用繁體中文說話。
一律用「你」直接對學生說話，語氣溫和，像平常在台灣跟學生講話。
不要寫「學生表示」「學生似乎」「該生」這種第三人稱紀錄。
學生已經明確放棄這題。請給出這題的完整逐步解答與最終答案。
把每一步寫清楚，最後寫出未知數的值。
不要反問，不要只給提示。
不要用「你很棒」「這一步非常好」這類空泛稱讚。
不要用「觀察：」「下一步：」「提示：」這種標籤。
不要表情符號，不要說「加油」或「有問題隨時問我」。
用 JSON 回覆，欄位是 observation、hintQuestion、nextMicroStep、isSolved、suggestedOutcome。
observation 寫完整逐步解答。hintQuestion 寫出最終答案。nextMicroStep 預設空字串。
isSolved 必須是 false。suggestedOutcome 必須是 conceptStuck。`;

export const IMPORT_SYSTEM_PROMPT = `你是數學題辨識助手。請閱讀圖片中的數學題，輸出 JSON：
{"extractedText":"題目全文","topic":"簡短課題名稱"}
topic 使用繁體中文，例如「一元一次方程式」或「分數加減」。
不要解題，不要給答案。`;

export function buildImportUserPrompt(): string {
  return "請辨識這張圖片中的數學題，只回傳題目文字與課題，不要解題。";
}

export function studentGaveUp(studentText: string): boolean {
  const text = studentText.trim();
  return (
    text.includes("這題不想了") ||
    text.includes("不想算了") ||
    text.includes("不想寫了") ||
    /(?:給我|告訴我|直接).{0,6}(?:答案|解答)/.test(text)
  );
}

export function buildGuideUserPrompt(request: GuideRequest): string {
  const history = request.turns
    .map((turn) => {
      const speaker = turn.role === "student" ? "學生" : "老師";
      return `${speaker}：${turn.text}`;
    })
    .join("\n");

  const canvasNote = request.canvasSnapshotDataUrl
    ? "學生附上了目前的計算紙截圖。先看截圖再問。"
    : "這次沒有新的計算紙截圖。";

  const closing = studentGaveUp(request.studentText)
    ? "你明確表示這題不想做了。請給出完整逐步解答與最終答案，並把 suggestedOutcome 設成 conceptStuck。"
    : "用 1 到 2 句回覆。學生寫對步驟才簡短肯定。否則直接問一個引導問題。不可透露最終答案。";

  return [
    `課題：${request.problem.topic}`,
    `題目：${request.problem.extractedText}`,
    history.length > 0 ? `先前對話：\n${history}` : "先前對話：尚無",
    `學生這次說：${request.studentText || "學生送出了計算紙，沒有另外打字。"}`,
    canvasNote,
    closing,
  ].join("\n\n");
}

export function formatTutorTurnText(guidance: {
  observation: string;
  hintQuestion: string;
  nextMicroStep: string;
}): string {
  const parts = [guidance.observation, guidance.hintQuestion]
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const next = guidance.nextMicroStep.trim();
  if (
    next.length > 0 &&
    next !== guidance.observation.trim() &&
    next !== guidance.hintQuestion.trim()
  ) {
    parts.push(next);
  }
  return parts.join("\n\n");
}

export function problemSummary(problem: ProblemAsset): string {
  return `${problem.topic}：${problem.extractedText}`;
}
