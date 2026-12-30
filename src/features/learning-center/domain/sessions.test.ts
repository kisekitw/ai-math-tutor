import { describe, expect, test } from "vitest";
import {
  adjacentSessionId,
  outcomeLabel,
  parseSavedProblemSession,
  parseSavedProblemSessions,
  sessionPosition,
  sourceKindLabel,
  visibleSessions,
} from "./sessions";
import type { SavedProblemSession } from "@/features/shared/domain";

const session: SavedProblemSession = {
  id: "session-1",
  sourceKind: "homework",
  problem: {
    imageDataUrl: "data:image/png;base64,aaa",
    mimeType: "image/png",
    extractedText: "解方程式：2x + 3 = 11",
    topic: "一元一次方程式",
  },
  turns: [],
  outcome: "in_progress",
  createdAt: "2026-12-30T00:00:00.000Z",
  updatedAt: "2026-12-30T00:00:00.000Z",
};

describe("visibleSessions", () => {
  test("keeps every session when the filter is all", () => {
    expect(visibleSessions([session], "all")).toEqual([session]);
  });

  test("keeps only the matching source kind", () => {
    const exam = { ...session, id: "session-2", sourceKind: "exam" as const };
    expect(visibleSessions([session, exam], "exam")).toEqual([exam]);
  });
});

test("parseSavedProblemSessions accepts a stored session list", () => {
  expect(parseSavedProblemSessions([session])).toEqual({
    ok: true,
    value: [session],
  });
});

test("parseSavedProblemSession rejects incomplete stored records", () => {
  expect(parseSavedProblemSession(null).ok).toBe(false);
  expect(parseSavedProblemSession({ ...session, id: "  " }).ok).toBe(false);
  expect(parseSavedProblemSession({ ...session, turns: "nope" }).ok).toBe(false);
  expect(parseSavedProblemSession({ ...session, outcome: "done" }).ok).toBe(
    false,
  );
  expect(
    parseSavedProblemSession({
      ...session,
      turns: [{ id: "bad" }],
    }).ok,
  ).toBe(false);
  expect(parseSavedProblemSessions("nope").ok).toBe(false);
});

test("session position and neighbors follow list order", () => {
  const second = { ...session, id: "session-2" };
  expect(sessionPosition([session, second], "session-2")).toEqual({
    index: 2,
    total: 2,
  });
  expect(sessionPosition([session], "missing")).toBeNull();
  expect(adjacentSessionId([session, second], "session-1", 1)).toBe("session-2");
  expect(adjacentSessionId([session, second], "session-2", 1)).toBeNull();
  expect(adjacentSessionId([session], "missing", -1)).toBeNull();
});

test("outcome and source labels stay in Traditional Chinese", () => {
  expect(outcomeLabel("in_progress")).toBe("解題中");
  expect(outcomeLabel("correct")).toBe("答對");
  expect(outcomeLabel("incorrect")).toBe("作答錯誤");
  expect(outcomeLabel("conceptStuck")).toBe("觀念卡關");
  expect(sourceKindLabel("homework")).toBe("作業");
  expect(sourceKindLabel("exam")).toBe("試卷");
});
