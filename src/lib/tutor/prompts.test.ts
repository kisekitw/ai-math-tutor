import { expect, test } from "vitest";
import {
  buildGuideUserPrompt,
  SOCRATIC_SYSTEM_PROMPT,
} from "./prompts";

test("Socratic prompt forbids revealing the final answer", () => {
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("絕對不可透露最終答案");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("不可把整題解完");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("先具體肯定學生已經做對的地方");
  expect(SOCRATIC_SYSTEM_PROMPT).toContain("每次只問一個聚焦的引導問題");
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

  expect(prompt).toContain("絕對不可透露最終答案");
  expect(prompt).toContain("只問一個引導問題");
  expect(prompt).not.toContain("x = 4");
});
