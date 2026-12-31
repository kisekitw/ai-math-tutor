import { afterEach, describe, expect, test, vi } from "vitest";
import {
  SESSIONS_STORAGE_KEY,
  loadSessions,
  saveSessions,
} from "./session-storage";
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

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("loadSessions", () => {
  test("returns an empty list when nothing is stored", () => {
    expect(loadSessions()).toEqual([]);
  });

  test("returns saved sessions", () => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify([session]));
    expect(loadSessions()).toEqual([{ ...session, elapsedSeconds: 0 }]);
  });

  test("degrades corrupt JSON to an empty list", () => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, "{not json");
    expect(loadSessions()).toEqual([]);
  });

  test("degrades a mismatched payload to an empty list", () => {
    localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify([{ id: "broken" }]),
    );
    expect(loadSessions()).toEqual([]);
  });
});

describe("saveSessions", () => {
  test("writes sessions that loadSessions can read back", () => {
    expect(saveSessions([session])).toEqual({
      ok: true,
      trimmed: false,
      sessions: [session],
    });
    expect(loadSessions()).toEqual([{ ...session, elapsedSeconds: 0 }]);
  });

  test("trims the oldest sessions when storage quota is exceeded", () => {
    const older: SavedProblemSession = {
      ...session,
      id: "session-old",
      createdAt: "2026-12-29T00:00:00.000Z",
      updatedAt: "2026-12-29T00:00:00.000Z",
    };
    const newer: SavedProblemSession = {
      ...session,
      id: "session-new",
      createdAt: "2026-12-30T01:00:00.000Z",
      updatedAt: "2026-12-30T01:00:00.000Z",
    };

    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length > 1) {
        const error = new DOMException("quota", "QuotaExceededError");
        throw error;
      }
      return original.call(this, key, value);
    });

    const result = saveSessions([older, newer]);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected save to succeed after trimming");
    }
    expect(result.trimmed).toBe(true);
    expect(loadSessions().map((item) => item.id)).toEqual(["session-new"]);
  });
});
