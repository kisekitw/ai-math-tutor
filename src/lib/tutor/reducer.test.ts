import { describe, expect, test } from "vitest";
import {
  initialWorkspaceState,
  outcomeLabel,
  workspaceReducer,
} from "./reducer";
import type { ProblemAsset, TutorTurn } from "./types";

const problem: ProblemAsset = {
  imageDataUrl: "data:image/png;base64,aaa",
  mimeType: "image/png",
  extractedText: "解方程式：2x + 3 = 11",
  topic: "一元一次方程式",
};

const studentTurn: TutorTurn = {
  id: "s1",
  role: "student",
  text: "我先把 3 移到右邊",
  createdAt: "2026-12-30T00:00:00.000Z",
};

describe("workspaceReducer", () => {
  test("starts empty and records an import preview", () => {
    expect(initialWorkspaceState).toEqual({ phase: "empty" });
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "import_started",
        previewUrl: "blob:preview",
      }),
    ).toEqual({ phase: "importing", previewUrl: "blob:preview" });
  });

  test("returns to empty with a Traditional Chinese error when import fails", () => {
    const importing = workspaceReducer(initialWorkspaceState, {
      type: "import_started",
      previewUrl: "blob:preview",
    });
    expect(
      workspaceReducer(importing, {
        type: "import_failed",
        error: "圖片不可超過 5MB。",
      }),
    ).toEqual({ phase: "empty", error: "圖片不可超過 5MB。" });
  });

  test("ready state keeps topic, turns, and in-progress outcome together", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      problem,
      sessionId: "session-1",
    });
    expect(ready).toEqual({
      phase: "ready",
      sessionId: "session-1",
      problem,
      turns: [],
      outcome: "in_progress",
      pending: false,
    });
  });

  test("a tutor turn can update the recorded outcome", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      problem,
      sessionId: "session-1",
    });
    const pending = workspaceReducer(ready, {
      type: "student_turn_added",
      turn: studentTurn,
    });
    expect(pending.phase).toBe("ready");
    if (pending.phase !== "ready") {
      throw new Error("expected ready");
    }
    expect(pending.pending).toBe(true);

    const guided = workspaceReducer(pending, {
      type: "tutor_turn_added",
      turn: {
        id: "t1",
        role: "tutor",
        text: "你這一步是對的。接下來要先做什麼？",
        createdAt: "2026-12-30T00:01:00.000Z",
        guidance: {
          observation: "你這一步是對的。",
          hintQuestion: "接下來要先做什麼？",
          nextMicroStep: "先處理常數項。",
          isSolved: true,
          suggestedOutcome: "correct",
        },
      },
    });

    expect(guided.phase).toBe("ready");
    if (guided.phase !== "ready") {
      throw new Error("expected ready");
    }
    expect(guided.outcome).toBe("correct");
    expect(guided.pending).toBe(false);
    expect(guided.turns).toHaveLength(2);
  });

  test("reset clears the session", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      problem,
      sessionId: "session-1",
    });
    expect(workspaceReducer(ready, { type: "reset" })).toEqual({
      phase: "empty",
    });
  });

  test("outcome labels stay in Traditional Chinese", () => {
    expect(outcomeLabel("in_progress")).toBe("解題中");
    expect(outcomeLabel("correct")).toBe("答對");
    expect(outcomeLabel("incorrect")).toBe("作答錯誤");
    expect(outcomeLabel("conceptStuck")).toBe("觀念卡關");
  });
});
