import { describe, expect, test } from "vitest";
import { MockTutorProvider, toStudentFacingError } from "./provider";
import type { GuideRequest } from "./types";

const baseRequest: GuideRequest = {
  problem: {
    imageDataUrl: "data:image/png;base64,aaa",
    mimeType: "image/png",
    extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
    topic: "一元一次方程式",
  },
  turns: [],
  studentText: "我把計算紙上的步驟送給老師看。",
};

describe("MockTutorProvider", () => {
  test("keeps the session in progress after a hint request", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      turns: [
        {
          id: "s1",
          role: "student",
          text: "我把計算紙上的步驟送給老師看。",
          createdAt: "2026-12-30T00:00:00.000Z",
        },
      ],
      studentText: "給我提示",
    });
    expect(guidance.isSolved).toBe(false);
    expect(guidance.suggestedOutcome).toBeUndefined();
    expect(guidance.observation).toBe("左邊現在是 2x + 3。");
    expect(guidance.nextMicroStep).toBe("");
  });

  test("gives a distinct example reply", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "舉個例子",
    });
    expect(guidance.observation).toContain("□ + 3 = 11");
    expect(guidance.nextMicroStep).toBe("");
  });

  test("marks conceptStuck when the student wants to stop", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "這題不想了",
    });
    expect(guidance.suggestedOutcome).toBe("conceptStuck");
  });

  test("marks correct only after a real solving step", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      turns: [
        {
          id: "s1",
          role: "student",
          text: "我把計算紙上的步驟送給老師看。",
          createdAt: "2026-12-30T00:00:00.000Z",
        },
      ],
      studentText: "兩邊先減 3，得到 2x = 8。",
    });
    expect(guidance.suggestedOutcome).toBe("correct");
  });
});

test("English network errors become a Traditional Chinese fallback", () => {
  expect(toStudentFacingError(new Error("fetch failed"), "題目匯入失敗，請再試一次。")).toBe(
    "題目匯入失敗，請再試一次。",
  );
});
