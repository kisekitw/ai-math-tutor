import {
  GUIDE_PAYLOAD_MESSAGE,
  isProblemOutcome,
  isProblemSourceKind,
  parseProblemAsset,
  parseTutorTurn,
} from "@/features/shared/domain";
import type {
  ParseResult,
  ProblemOutcome,
  ProblemSourceKind,
  SavedProblemSession,
  SessionFilter,
  TutorTurn,
} from "@/features/shared/domain";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseSavedProblemSession(
  raw: unknown,
): ParseResult<SavedProblemSession> {
  if (!isRecord(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  if (
    typeof raw.id !== "string" ||
    raw.id.trim().length === 0 ||
    !isProblemSourceKind(raw.sourceKind) ||
    typeof raw.createdAt !== "string" ||
    typeof raw.updatedAt !== "string"
  ) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const problem = parseProblemAsset(raw.problem);
  if (!problem.ok) {
    return problem;
  }

  if (!Array.isArray(raw.turns)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  const turns: TutorTurn[] = [];
  for (const turn of raw.turns) {
    const parsedTurn = parseTutorTurn(turn);
    if (!parsedTurn.ok) {
      return parsedTurn;
    }
    turns.push(parsedTurn.value);
  }

  if (raw.outcome !== "in_progress" && !isProblemOutcome(raw.outcome)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const elapsedSeconds = parseElapsedSeconds(raw.elapsedSeconds);

  return {
    ok: true,
    value: {
      id: raw.id,
      sourceKind: raw.sourceKind,
      problem: problem.value,
      turns,
      outcome: raw.outcome,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      elapsedSeconds,
    },
  };
}

function parseElapsedSeconds(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

export function parseSavedProblemSessions(
  raw: unknown,
): ParseResult<SavedProblemSession[]> {
  if (!Array.isArray(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  const sessions: SavedProblemSession[] = [];
  for (const item of raw) {
    const parsed = parseSavedProblemSession(item);
    if (!parsed.ok) {
      return parsed;
    }
    sessions.push(parsed.value);
  }
  return { ok: true, value: sessions };
}

export function visibleSessions(
  sessions: SavedProblemSession[],
  filter: SessionFilter,
): SavedProblemSession[] {
  if (filter === "all") {
    return sessions;
  }
  return sessions.filter((session) => session.sourceKind === filter);
}

export function sessionPosition(
  sessions: SavedProblemSession[],
  sessionId: string,
): { index: number; total: number } | null {
  const index = sessions.findIndex((session) => session.id === sessionId);
  if (index < 0) {
    return null;
  }
  return { index: index + 1, total: sessions.length };
}

export function adjacentSessionId(
  sessions: SavedProblemSession[],
  sessionId: string,
  delta: -1 | 1,
): string | null {
  const index = sessions.findIndex((session) => session.id === sessionId);
  if (index < 0) {
    return null;
  }
  return sessions[index + delta]?.id ?? null;
}

export function outcomeLabel(
  outcome: ProblemOutcome | "in_progress",
): "解題中" | "答對" | "作答錯誤" | "觀念卡關" {
  switch (outcome) {
    case "in_progress":
      return "解題中";
    case "correct":
      return "答對";
    case "incorrect":
      return "作答錯誤";
    case "conceptStuck":
      return "觀念卡關";
    default: {
      const exhaustive: never = outcome;
      return exhaustive;
    }
  }
}

export function sourceKindLabel(
  sourceKind: ProblemSourceKind,
): "作業" | "試卷" {
  switch (sourceKind) {
    case "homework":
      return "作業";
    case "exam":
      return "試卷";
    default: {
      const exhaustive: never = sourceKind;
      return exhaustive;
    }
  }
}
