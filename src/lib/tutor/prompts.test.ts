import { expect, test } from "vitest";
import {
  buildGuideUserPrompt,
  formatTutorTurnText,
  SOCRATIC_SYSTEM_PROMPT,
} from "./prompts";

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

test("guide user prompt repeats the no-answer constraint", () => {
  const prompt = buildGuideUserPrompt({
    problem: {
      imageDataUrl: "data:image/png;base64,aaa",
      mimeType: "image/png",
      extractedText: "解方程式：2x + 3 = 11",
      topic: "一元一次方程式",
    },
    turns: [],
    studentText: "我先減 3",
  });

  expect(prompt).toContain("不可透露最終答案");
  expect(prompt).toContain("直接問一個引導問題");
  expect(prompt).not.toContain("x = 4");
  expect(prompt).not.toContain("下一步：");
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
