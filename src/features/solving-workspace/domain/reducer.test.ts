import { describe, expect, test } from "vitest";
import {
  activeSession,
  initialWorkspaceState,
  workspaceReducer,
} from "./reducer";
import { outcomeLabel, sourceKindLabel } from "@/features/learning-center";
import type { ProblemAsset, SavedProblemSession, TutorTurn } from "@/features/shared/domain";

const problem: ProblemAsset = {
  imageDataUrl: "data:image/png;base64,aaa",
  mimeType: "image/png",
  extractedText: "解方程式：2x + 3 = 11",
  topic: "一元一次方程式",
};

const secondProblem: ProblemAsset = {
  ...problem,
  extractedText: "計算：3x - 5 = 7",
  topic: "一元一次方程式",
};

const studentTurn: TutorTurn = {
  id: "s1",
  role: "student",
  text: "我先把 3 移到右邊",
  createdAt: "2026-12-30T00:00:00.000Z",
};

function sessionFrom(
  id: string,
  nextProblem: ProblemAsset,
  sourceKind: SavedProblemSession["sourceKind"] = "homework",
): SavedProblemSession {
  return {
    id,
    sourceKind,
    problem: nextProblem,
    turns: [],
    outcome: "in_progress",
    createdAt: "2026-12-30T00:00:00.000Z",
    updatedAt: "2026-12-30T00:00:00.000Z",
  };
}

describe("workspaceReducer", () => {
  test("starts on the empty center view", () => {
    expect(initialWorkspaceState).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
    });
  });

  test("records a crop draft after a file is chosen", () => {
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "crop_started",
        imageDataUrl: "data:image/png;base64,aaa",
        mimeType: "image/png",
      }),
    ).toMatchObject({
      view: "cropping",
      draft: {
        imageDataUrl: "data:image/png;base64,aaa",
        mimeType: "image/png",
        sourceKind: "homework",
      },
    });
  });

  test("returns to center with a Traditional Chinese error when import fails", () => {
    const cropping = workspaceReducer(initialWorkspaceState, {
      type: "crop_started",
      imageDataUrl: "data:image/png;base64,aaa",
      mimeType: "image/png",
    });
    const importing = workspaceReducer(cropping, {
      type: "import_started",
      previewUrl: "data:image/png;base64,aaa",
      sourceKind: "homework",
    });
    expect(
      workspaceReducer(importing, {
        type: "import_failed",
        error: "圖片不可超過 5MB。",
      }),
    ).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
      error: "圖片不可超過 5MB。",
    });
  });

  test("import success stores the session once and opens it", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem, "exam"),
    });
    expect(ready.view).toBe("ready");
    if (ready.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(ready.activeSessionId).toBe("session-1");
    expect(ready.sessions).toHaveLength(1);
    expect(ready.sessions[0]?.sourceKind).toBe("exam");
    expect(activeSession(ready)?.problem).toEqual(problem);
    expect(activeSession(ready)?.turns).toEqual([]);
    expect(activeSession(ready)?.outcome).toBe("in_progress");
    expect(ready).not.toHaveProperty("problem");
    expect(ready).not.toHaveProperty("turns");
  });

  test("a tutor turn updates the active session outcome in the list", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem),
    });
    const pending = workspaceReducer(ready, {
      type: "student_turn_added",
      turn: studentTurn,
    });
    expect(pending.view).toBe("ready");
    if (pending.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(pending.pending).toBe(true);
    expect(activeSession(pending)?.turns).toHaveLength(1);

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

    expect(guided.view).toBe("ready");
    if (guided.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(activeSession(guided)?.outcome).toBe("correct");
    expect(guided.pending).toBe(false);
    expect(activeSession(guided)?.turns).toHaveLength(2);
    expect(guided.sessions[0]?.outcome).toBe("correct");
  });

  test("returning to the learning center keeps saved sessions", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem),
    });
    expect(workspaceReducer(ready, { type: "go_to_center" })).toEqual({
      view: "center",
      sessions: [sessionFrom("session-1", problem)],
      filter: "all",
    });
  });

  test("switching sessions keeps each problem's turns", () => {
    const first = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem),
    });
    const withTurn = workspaceReducer(first, {
      type: "student_turn_added",
      turn: studentTurn,
    });
    const second = workspaceReducer(withTurn, {
      type: "import_succeeded",
      session: sessionFrom("session-2", secondProblem, "exam"),
    });
    const switched = workspaceReducer(second, {
      type: "open_session",
      sessionId: "session-1",
    });
    expect(switched.view).toBe("ready");
    if (switched.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(switched.activeSessionId).toBe("session-1");
    expect(activeSession(switched)?.turns).toEqual([studentTurn]);
    expect(switched.sessions[1]?.turns).toEqual([]);
  });

  test("deleting the last session returns to the empty center", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem),
    });
    const center = workspaceReducer(ready, { type: "go_to_center" });
    expect(
      workspaceReducer(center, {
        type: "delete_session",
        sessionId: "session-1",
      }),
    ).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
    });
  });

  test("hydrating sessions stays on the learning center", () => {
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "sessions_hydrated",
        sessions: [sessionFrom("session-1", problem, "exam")],
      }),
    ).toEqual({
      view: "center",
      sessions: [sessionFrom("session-1", problem, "exam")],
      filter: "all",
    });
  });

  test("crop, filter, request, and storage actions update the matching view", () => {
    const cropping = workspaceReducer(initialWorkspaceState, {
      type: "crop_started",
      imageDataUrl: "data:image/png;base64,aaa",
      mimeType: "image/png",
    });
    const resized = workspaceReducer(cropping, {
      type: "crop_rect_changed",
      cropRect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
    });
    expect(resized.view).toBe("cropping");
    if (resized.view !== "cropping") {
      throw new Error("expected cropping");
    }
    expect(resized.draft.cropRect).toEqual({
      x: 0.1,
      y: 0.1,
      width: 0.5,
      height: 0.5,
    });
    const examDraft = workspaceReducer(resized, {
      type: "source_kind_changed",
      sourceKind: "exam",
    });
    expect(examDraft.view).toBe("cropping");
    if (examDraft.view !== "cropping") {
      throw new Error("expected cropping");
    }
    expect(examDraft.draft.sourceKind).toBe("exam");
    expect(workspaceReducer(examDraft, { type: "crop_cancelled" })).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
    });

    const ready = workspaceReducer(initialWorkspaceState, {
      type: "import_succeeded",
      session: sessionFrom("session-1", problem),
    });
    expect(
      workspaceReducer(ready, {
        type: "session_problem_updated",
        sessionId: "session-1",
        problem: secondProblem,
      }),
    ).toMatchObject({
      sessions: [{ id: "session-1", problem: secondProblem }],
    });
    expect(
      workspaceReducer(ready, { type: "crop_rect_changed", cropRect: { x: 0, y: 0, width: 1, height: 1 } }),
    ).toBe(ready);
    const pending = workspaceReducer(ready, { type: "request_started" });
    expect(pending.view).toBe("ready");
    if (pending.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(pending.pending).toBe(true);
    expect(
      workspaceReducer(pending, { type: "request_failed", error: "請再試一次。" }),
    ).toMatchObject({ pending: false, error: "請再試一次。" });
    expect(
      workspaceReducer(ready, {
        type: "sessions_replaced",
        sessions: [sessionFrom("session-1", problem)],
      }),
    ).toMatchObject({ view: "ready", activeSessionId: "session-1" });
    expect(
      workspaceReducer(ready, { type: "sessions_replaced", sessions: [] }),
    ).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
    });
    expect(
      workspaceReducer(ready, { type: "delete_session", sessionId: "session-1" }),
    ).toEqual({
      view: "center",
      sessions: [],
      filter: "all",
    });
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "filter_changed",
        filter: "exam",
      }),
    ).toMatchObject({ filter: "exam" });
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "storage_warning",
        warning: "儲存空間不足，已移除較早的題目紀錄。",
      }),
    ).toMatchObject({
      storageWarning: "儲存空間不足，已移除較早的題目紀錄。",
    });
    expect(
      workspaceReducer(ready, {
        type: "storage_warning",
        warning: "儲存空間不足，已移除較早的題目紀錄。",
      }),
    ).toBe(ready);
    expect(
      workspaceReducer(initialWorkspaceState, { type: "request_started" }),
    ).toBe(initialWorkspaceState);
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "open_session",
        sessionId: "missing",
      }),
    ).toBe(initialWorkspaceState);
    expect(activeSession(initialWorkspaceState)).toBeNull();
  });

  test("elapsed seconds persist on the active ready session", () => {
    const ready = workspaceReducer(
      workspaceReducer(initialWorkspaceState, {
        type: "sessions_hydrated",
        sessions: [sessionFrom("session-1", problem)],
      }),
      { type: "open_session", sessionId: "session-1" },
    );
    const timed = workspaceReducer(ready, {
      type: "elapsed_seconds_changed",
      sessionId: "session-1",
      elapsedSeconds: 12.9,
    });
    expect(timed.view).toBe("ready");
    if (timed.view !== "ready") {
      throw new Error("expected ready");
    }
    expect(timed.sessions[0]?.elapsedSeconds).toBe(12);
    expect(
      workspaceReducer(timed, {
        type: "elapsed_seconds_changed",
        sessionId: "other",
        elapsedSeconds: 3,
      }),
    ).toBe(timed);
    expect(
      workspaceReducer(initialWorkspaceState, {
        type: "elapsed_seconds_changed",
        sessionId: "session-1",
        elapsedSeconds: 3,
      }),
    ).toBe(initialWorkspaceState);
  });

  test("outcome and source labels stay in Traditional Chinese", () => {
    expect(outcomeLabel("in_progress")).toBe("解題中");
    expect(outcomeLabel("correct")).toBe("答對");
    expect(outcomeLabel("incorrect")).toBe("作答錯誤");
    expect(outcomeLabel("conceptStuck")).toBe("觀念卡關");
    expect(sourceKindLabel("homework")).toBe("作業");
    expect(sourceKindLabel("exam")).toBe("試卷");
  });
});
