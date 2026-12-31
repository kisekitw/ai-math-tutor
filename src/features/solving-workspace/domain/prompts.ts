import {
  DEFAULT_TUTOR_SETTINGS,
  gradeLabel,
} from "@/features/tutor-settings";
import type {
  GradeLevel,
  GuideRequest,
  GuidanceMode,
  ProblemAsset,
  TutorPersona,
  TutorSettings,
} from "@/features/shared/domain";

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

export function isOffTopicStudentText(studentText: string): boolean {
  return /遊戲|動漫|天氣|晚餐|聊天/.test(studentText);
}

export function buildGuideSystemPrompt(
  settings: TutorSettings,
  gaveUp: boolean,
): string {
  const resolved = settings ?? DEFAULT_TUTOR_SETTINGS;
  const base = gaveUp ? WORKED_SOLUTION_SYSTEM_PROMPT : SOCRATIC_SYSTEM_PROMPT;
  return [
    base,
    gradeInstruction(resolved.grade),
    guidanceModeInstruction(resolved.guidanceMode, gaveUp),
    personaInstruction(resolved.persona),
    MATH_FOCUS_GUARDRAIL,
  ].join("\n");
}

const MATH_FOCUS_GUARDRAIL = `如果學生傳來跟數學無關的閒聊，例如遊戲、動漫、天氣、晚餐或聊天，用一句短話溫和拒絕，並把話題拉回目前這題數學。不要跟著閒聊，也不要因此說出最終答案。`;

function gradeInstruction(grade: GradeLevel): string {
  const label = gradeLabel(grade);
  if (grade.startsWith("G")) {
    return `學生目前是${label}。用這個年級聽得懂的詞，不要用國中才教的代數術語。`;
  }
  if (grade.startsWith("J")) {
    return `學生目前是${label}。可以用國中程度的詞，但一次只講一個觀念。`;
  }
  return `學生目前是${label}。可以用高中程度的詞，但仍要短、清楚。`;
}

function guidanceModeInstruction(mode: GuidanceMode, gaveUp: boolean): string {
  if (gaveUp) {
    return "學生已放棄這題。引導強度不改變完整解答的要求。";
  }
  if (mode === "challenge") {
    return "目前是挑戰模式。只給高層方向和反思問題，不要把下一步拆成很細的操作。";
  }
  return "目前是標準模式。給比較清楚的一步一步小提示，讓學生知道下一小步要做什麼。";
}

function personaInstruction(persona: TutorPersona): string {
  switch (persona) {
    case "warmSenior":
      return "目前風格是暖心學長姐。語氣溫和，像坐在旁邊陪你想。只改語氣，不改蘇格拉底規則。";
    case "studyBuddy":
      return "目前風格是讀書會夥伴。可以用「我們」一起討論，像同學互相提醒。只改語氣，不改蘇格拉底規則。";
    case "funnyClassmate":
      return "目前風格是開心果同學。語氣輕鬆，可以有一點玩笑，但不要離題，也不要說出答案。只改語氣，不改蘇格拉底規則。";
    case "cramSchoolPro":
      return "目前風格是補習班名師。講重點、抓步驟，語氣俐落。只改語氣，不改蘇格拉底規則。";
    default: {
      const exhaustive: never = persona;
      return exhaustive;
    }
  }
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

  const canvasCount =
    request.canvasSnapshotDataUrls && request.canvasSnapshotDataUrls.length > 0
      ? request.canvasSnapshotDataUrls.length
      : request.canvasSnapshotDataUrl
        ? 1
        : 0;
  const canvasNote =
    canvasCount > 1
      ? `學生附上了 ${canvasCount} 頁有筆跡的計算紙截圖。先看截圖再問。`
      : canvasCount === 1
        ? "學生附上了目前的計算紙截圖。先看截圖再問。"
        : "這次沒有新的計算紙截圖。";

  const typedAnswerNote = request.typedAnswer
    ? `學生輸入的答案：${request.typedAnswer}`
    : "";
  const workPhotoNote = request.workPhotoDataUrl
    ? "學生附上了紙本算式照片。先看照片再問。"
    : "";

  const closing = studentGaveUp(request.studentText)
    ? "你明確表示這題不想做了。請給出完整逐步解答與最終答案，並把 suggestedOutcome 設成 conceptStuck。"
    : "用 1 到 2 句回覆。學生寫對步驟才簡短肯定。否則直接問一個引導問題。不可透露最終答案。";

  return [
    `課題：${request.problem.topic}`,
    `題目：${request.problem.extractedText}`,
    `年級：${gradeLabel((request.settings ?? DEFAULT_TUTOR_SETTINGS).grade)}`,
    history.length > 0 ? `先前對話：\n${history}` : "先前對話：尚無",
    `學生這次說：${request.studentText || "學生送出了計算紙，沒有另外打字。"}`,
    typedAnswerNote,
    canvasNote,
    workPhotoNote,
    closing,
  ]
    .filter((part) => part.length > 0)
    .join("\n\n");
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
