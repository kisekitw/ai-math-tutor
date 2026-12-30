import { parseSavedProblemSessions } from "../domain/sessions";
import type { SavedProblemSession } from "@/features/shared/domain";

export const SESSIONS_STORAGE_KEY = "ai-math-tutor.sessions.v1";

export const STORAGE_TRIM_WARNING =
  "儲存空間不足，已移除較早的題目紀錄。";

export type SaveSessionsResult =
  | {
      ok: true;
      trimmed: boolean;
      sessions: SavedProblemSession[];
      warning?: string;
    }
  | { ok: false; sessions: SavedProblemSession[]; warning: string };

export function loadSessions(): SavedProblemSession[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw === null || raw.length === 0) {
      return [];
    }
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = parseSavedProblemSessions(parsedJson);
    return parsed.ok ? parsed.value : [];
  } catch {
    return [];
  }
}

export function saveSessions(
  sessions: SavedProblemSession[],
): SaveSessionsResult {
  if (typeof window === "undefined") {
    return { ok: true, trimmed: false, sessions };
  }

  let remaining = [...sessions];
  let trimmed = false;

  while (remaining.length >= 0) {
    try {
      window.localStorage.setItem(
        SESSIONS_STORAGE_KEY,
        JSON.stringify(remaining),
      );
      return trimmed
        ? {
            ok: true,
            trimmed: true,
            sessions: remaining,
            warning: STORAGE_TRIM_WARNING,
          }
        : { ok: true, trimmed: false, sessions: remaining };
    } catch (error) {
      if (!isQuotaExceeded(error) || remaining.length === 0) {
        return {
          ok: false,
          sessions: remaining,
          warning: "題目紀錄暫時無法儲存，重新整理後可能會消失。",
        };
      }
      remaining = dropOldest(remaining);
      trimmed = true;
    }
  }

  return {
    ok: false,
    sessions: remaining,
    warning: "題目紀錄暫時無法儲存，重新整理後可能會消失。",
  };
}

function dropOldest(sessions: SavedProblemSession[]): SavedProblemSession[] {
  if (sessions.length === 0) {
    return sessions;
  }
  let oldestIndex = 0;
  for (let index = 1; index < sessions.length; index += 1) {
    if (sessions[index]!.createdAt < sessions[oldestIndex]!.createdAt) {
      oldestIndex = index;
    }
  }
  return sessions.filter((_, index) => index !== oldestIndex);
}

function isQuotaExceeded(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" || error.code === 22)
  );
}
