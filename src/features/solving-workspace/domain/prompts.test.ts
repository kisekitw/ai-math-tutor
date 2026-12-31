import { expect, test } from "vitest";
import {
  buildGuideSystemPrompt,
  buildGuideUserPrompt,
  formatTutorTurnText,
  isOffTopicStudentText,
  SOCRATIC_SYSTEM_PROMPT,
  WORKED_SOLUTION_SYSTEM_PROMPT,
  studentGaveUp,
  buildImportUserPrompt,
  problemSummary,
} from "./prompts";
import { DEFAULT_TUTOR_SETTINGS } from "@/features/tutor-settings";

const sampleProblem = {
  imageDataUrl: "data:image/png;base64,aaa",
  mimeType: "image/png" as const,
  extractedText: "解方程式：2x + 3 = 11",
  topic: "一元一次方程式",
};

test("Socratic prompt forbids revealing the final answer", () => {
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不可說出最終答案");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不可把整題解完");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("最後只問一個引導問題");
});

test("Socratic prompt bans AI-sloppy tutor speech", () => {
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不要用「你很棒」");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不要用「觀察：」「下一步：」「提示：」");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不要條列，不要表情符號");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不要說「加油」或「有問題隨時問我」");
  expect(SOCRATIC_SYSTEM_PROMPT).not.toContain("先具體肯定學生已經做對的地方");
});

test("Socratic prompt talks to the student as 你 and bans third-person notes", () => {
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("一律用「你」直接對學生說話");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不要寫「學生表示」");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("「學生似乎」");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("「該生」");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("nextMicroStep 預設空字串");
});

test("worked-solution prompt gives the full answer and talks as 你", () => {
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).toContain("完整逐步解答");
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).toContain("最終答案");
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).toContain("conceptStuck");
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).toContain("一律用「你」直接對學生說話");
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).toContain("不要寫「學生表示」");
  expect(WORKED_SOLUTION_SYSTEM_PROMPT).not.toContain("不可說出最終答案");
});

test("guide user prompt repeats the no-answer constraint", () => {
  const prompt = buildGuideUserPrompt({
    problem: sampleProblem,
    turns: [],
    studentText: "我先減 3",
  });

  expect(prompt).toContain("不可透露最終答案");
  expect(prompt).toContain("直接問一個引導問題");
  expect(prompt).not.toContain("x = 4");
  expect(prompt).not.toContain("下一步：");
});

test("hint and example turns keep the Socratic no-answer constraint", () => {
  for (const studentText of ["給我提示", "舉個例子"]) {
    const prompt = buildGuideUserPrompt({
      problem: sampleProblem,
      turns: [],
      studentText,
    });
    expect(studentGaveUp(studentText)).toBe(false);
    expect(studentGaveUp("  不想算了  ")).toBe(true);
    expect(studentGaveUp("請直接給我答案")).toBe(true);
    expect(prompt).toContain("不可透露最終答案");
    expect(prompt).not.toContain("完整逐步解答");
  }
});

test("give-up turns ask for the worked solution and final answer", () => {
  expect(studentGaveUp("這題不想了")).toBe(true);
  const prompt = buildGuideUserPrompt({
    problem: sampleProblem,
    turns: [],
    studentText: "這題不想了",
  });
  expect(prompt).toContain("完整逐步解答");
  expect(prompt).toContain("最終答案");
  expect(prompt).toContain("conceptStuck");
  expect(prompt).not.toContain("不可透露最終答案");
});

test("guide system prompt keeps Socratic rules and layers grade, mode, persona, and guardrail", () => {
  const elementary = buildGuideSystemPrompt(DEFAULT_TUTOR_SETTINGS, false);
  expect(elementary).toContain("不可說出最終答案");
  expect(elementary).toContain("一律用「你」直接對學生說話");
  expect(elementary).toContain("國小六年級");
  expect(elementary).toContain("不要用國中才教的代數術語");
  expect(elementary).toContain("標準模式");
  expect(elementary).toContain("暖心學長姐");
  expect(elementary).toContain("跟數學無關的閒聊");

  const challenge = buildGuideSystemPrompt(
    {
      grade: "J1",
      guidanceMode: "challenge",
      persona: "funnyClassmate",
    },
    false,
  );
  expect(challenge).toContain("國中一年級");
  expect(challenge).toContain("挑戰模式");
  expect(challenge).toContain("開心果同學");
  expect(challenge).toContain("不可說出最終答案");

  const gaveUp = buildGuideSystemPrompt(DEFAULT_TUTOR_SETTINGS, true);
  expect(gaveUp).toContain("完整逐步解答");
  expect(gaveUp).not.toContain("不可說出最終答案");
});

test("import prompt asks only for the problem text and topic", () => {
  expect(buildImportUserPrompt()).toContain("不要解題");
});

test("guide prompts cover high-school grade, remaining personas, history, and canvas", () => {
  expect(
    buildGuideSystemPrompt(
      { grade: "H1", guidanceMode: "standard", persona: "studyBuddy" },
      false,
    ),
  ).toContain("高中一年級");
  expect(
    buildGuideSystemPrompt(
      { grade: "J2", guidanceMode: "standard", persona: "cramSchoolPro" },
      true,
    ),
  ).toContain("補習班名師");
  expect(
    buildGuideSystemPrompt(DEFAULT_TUTOR_SETTINGS, true),
  ).toContain("學生已放棄這題");

  const withHistory = buildGuideUserPrompt({
    problem: sampleProblem,
    turns: [
      {
        id: "s1",
        role: "student",
        text: "我先減 3",
        createdAt: "2026-12-30T00:00:00.000Z",
      },
      {
        id: "t1",
        role: "tutor",
        text: "接下來呢？",
        createdAt: "2026-12-30T00:01:00.000Z",
      },
    ],
    studentText: "",
    canvasSnapshotDataUrl: "data:image/png;base64,aaa",
  });
  expect(withHistory).toContain("學生：我先減 3");
  expect(withHistory).toContain("老師：接下來呢？");
  expect(withHistory).toContain("學生附上了目前的計算紙截圖");
  expect(withHistory).toContain("學生送出了計算紙，沒有另外打字。");

  const withWork = buildGuideUserPrompt({
    problem: sampleProblem,
    turns: [],
    studentText: "請看我的答案",
    canvasSnapshotDataUrls: [
      "data:image/png;base64,aaa",
      "data:image/png;base64,bbb",
    ],
    typedAnswer: "x = 4",
    workPhotoDataUrl: "data:image/jpeg;base64,ccc",
  });
  expect(withWork).toContain("學生輸入的答案：x = 4");
  expect(withWork).toContain("學生附上了 2 頁有筆跡的計算紙截圖");
  expect(withWork).toContain("學生附上了紙本算式照片");
  expect(problemSummary(sampleProblem)).toBe(
    "一元一次方程式：解方程式：2x + 3 = 11",
  );
});

test("off-topic student text is detected from everyday chatter", () => {
  expect(isOffTopicStudentText("你喜歡看什麼動漫？")).toBe(true);
  expect(isOffTopicStudentText("兩邊先減 3")).toBe(false);
});

test("tutor turn text stays natural prose without a 下一步 label", () => {
  expect(
    formatTutorTurnText({
      observation: "看到你的算式了。",
      hintQuestion: "你打算先動哪一個？",
      nextMicroStep: "",
    }),
  ).toBe("看到你的算式了。\n\n你打算先動哪一個？");

  expect(
    formatTutorTurnText({
      observation: "兩邊先減 3 這步對了。",
      hintQuestion: "兩邊要一起怎麼算？",
      nextMicroStep: "先把 2x 留在左邊。",
    }),
  ).toBe("兩邊先減 3 這步對了。\n\n兩邊要一起怎麼算？\n\n先把 2x 留在左邊。");

  expect(
    formatTutorTurnText({
      observation: "看到你的算式了。",
      hintQuestion: "你打算先動哪一個？",
      nextMicroStep: "你打算先動哪一個？",
    }),
  ).not.toContain("下一步：");
});
