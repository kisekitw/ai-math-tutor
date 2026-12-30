import type { GuideRequest, ProblemAsset } from "./types";

export const SOCRATIC_SYSTEM_PROMPT = `你是一位使用繁體中文的國中小數學家教。
請遵守以下規則：
1. 先具體肯定學生已經做對的地方。
2. 每次只問一個聚焦的引導問題，幫學生自己想下一步。
3. 絕對不可透露最終答案，也不可把整題解完。
4. 不可直接給出計算結果、未知數的值，或完整解題步驟。
5. 若學生卡住，只給一個很小的下一步提示，仍然用問句收尾。
6. 用 observation、hintQuestion、nextMicroStep、isSolved、suggestedOutcome 組成 JSON。
7. suggestedOutcome 只能是 correct、incorrect、conceptStuck，或省略。
8. 學生還沒完成時，isSolved 必須是 false，且不要給 suggestedOutcome。`;

export const IMPORT_SYSTEM_PROMPT = `你是數學題辨識助手。請閱讀圖片中的數學題，輸出 JSON：
{"extractedText":"題目全文","topic":"簡短課題名稱"}
topic 使用繁體中文，例如「一元一次方程式」或「分數加減」。
不要解題，不要給答案。`;

export function buildImportUserPrompt(): string {
  return "請辨識這張圖片中的數學題，只回傳題目文字與課題，不要解題。";
}

export function buildGuideUserPrompt(request: GuideRequest): string {
  const history = request.turns
    .map((turn) => {
      const speaker = turn.role === "student" ? "學生" : "老師";
      return `${speaker}：${turn.text}`;
    })
    .join("\n");

  const canvasNote = request.canvasSnapshotDataUrl
    ? "學生附上了目前的計算紙截圖，請先看截圖再引導。"
    : "這次沒有新的計算紙截圖。";

  return [
    `課題：${request.problem.topic}`,
    `題目：${request.problem.extractedText}`,
    history.length > 0 ? `先前對話：\n${history}` : "先前對話：尚無",
    `學生這次說：${request.studentText || "（學生送出了計算紙，沒有另外打字）"}`,
    canvasNote,
    "請先肯定做對的地方，再只問一個引導問題。絕對不可透露最終答案。",
  ].join("\n\n");
}

export function formatTutorTurnText(guidance: {
  observation: string;
  hintQuestion: string;
  nextMicroStep: string;
}): string {
  return `${guidance.observation}\n\n${guidance.hintQuestion}\n\n下一步：${guidance.nextMicroStep}`;
}

export function problemSummary(problem: ProblemAsset): string {
  return `${problem.topic}：${problem.extractedText}`;
}
