import { DEFAULT_CROP_RECT } from "./crop";
import type {
  CropRect,
  ImageMimeType,
  ProblemOutcome,
  ProblemSourceKind,
  SavedProblemSession,
  SessionFilter,
  TutorTurn,
  WorkspaceState,
} from "./types";

export const initialWorkspaceState: WorkspaceState = {
  view: "center",
  sessions: [],
  filter: "all",
};

export type WorkspaceAction =
  | { type: "sessions_hydrated"; sessions: SavedProblemSession[] }
  | { type: "sessions_replaced"; sessions: SavedProblemSession[] }
  | {
      type: "crop_started";
      imageDataUrl: string;
      mimeType: ImageMimeType;
    }
  | { type: "crop_rect_changed"; cropRect: CropRect }
  | { type: "source_kind_changed"; sourceKind: ProblemSourceKind }
  | { type: "crop_cancelled" }
  | {
      type: "import_started";
      previewUrl: string;
      sourceKind: ProblemSourceKind;
    }
  | { type: "import_failed"; error: string }
  | { type: "import_succeeded"; session: SavedProblemSession }
  | { type: "go_to_center" }
  | { type: "open_session"; sessionId: string }
  | { type: "delete_session"; sessionId: string }
  | { type: "filter_changed"; filter: SessionFilter }
  | { type: "request_started" }
  | { type: "request_failed"; error: string }
  | { type: "student_turn_added"; turn: TutorTurn }
  | { type: "tutor_turn_added"; turn: TutorTurn }
  | { type: "storage_warning"; warning: string };

export function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  switch (action.type) {
    case "sessions_hydrated":
      return {
        view: "center",
        sessions: action.sessions,
        filter: state.filter,
      };
    case "sessions_replaced": {
      if (
        state.view === "ready" &&
        !action.sessions.some((session) => session.id === state.activeSessionId)
      ) {
        return {
          view: "center",
          sessions: action.sessions,
          filter: state.filter,
        };
      }
      return { ...state, sessions: action.sessions };
    }
    case "crop_started":
      return {
        view: "cropping",
        sessions: state.sessions,
        filter: state.filter,
        draft: {
          imageDataUrl: action.imageDataUrl,
          mimeType: action.mimeType,
          sourceKind: "homework",
          cropRect: DEFAULT_CROP_RECT,
        },
      };
    case "crop_rect_changed":
      if (state.view !== "cropping") {
        return state;
      }
      return {
        ...state,
        draft: { ...state.draft, cropRect: action.cropRect },
      };
    case "source_kind_changed":
      if (state.view !== "cropping") {
        return state;
      }
      return {
        ...state,
        draft: { ...state.draft, sourceKind: action.sourceKind },
      };
    case "crop_cancelled":
      return {
        view: "center",
        sessions: state.sessions,
        filter: state.filter,
      };
    case "import_started":
      return {
        view: "importing",
        sessions: state.sessions,
        filter: state.filter,
        previewUrl: action.previewUrl,
        sourceKind: action.sourceKind,
      };
    case "import_failed":
      return {
        view: "center",
        sessions: state.sessions,
        filter: state.filter,
        error: action.error,
      };
    case "import_succeeded":
      return {
        view: "ready",
        sessions: [...state.sessions, action.session],
        filter: state.filter,
        activeSessionId: action.session.id,
        pending: false,
      };
    case "go_to_center":
      return {
        view: "center",
        sessions: state.sessions,
        filter: state.filter,
      };
    case "open_session": {
      const exists = state.sessions.some(
        (session) => session.id === action.sessionId,
      );
      if (!exists) {
        return state;
      }
      return {
        view: "ready",
        sessions: state.sessions,
        filter: state.filter,
        activeSessionId: action.sessionId,
        pending: false,
      };
    }
    case "delete_session": {
      const sessions = state.sessions.filter(
        (session) => session.id !== action.sessionId,
      );
      if (state.view === "ready" && state.activeSessionId === action.sessionId) {
        return {
          view: "center",
          sessions,
          filter: state.filter,
        };
      }
      return { ...state, sessions };
    }
    case "filter_changed":
      return { ...state, filter: action.filter };
    case "request_started":
      if (state.view !== "ready") {
        return state;
      }
      return { ...state, pending: true, error: undefined };
    case "request_failed":
      if (state.view !== "ready") {
        return state;
      }
      return { ...state, pending: false, error: action.error };
    case "student_turn_added":
      if (state.view !== "ready") {
        return state;
      }
      return {
        ...state,
        pending: true,
        error: undefined,
        sessions: updateSession(state.sessions, state.activeSessionId, (session) => ({
          ...session,
          turns: [...session.turns, action.turn],
          updatedAt: action.turn.createdAt,
        })),
      };
    case "tutor_turn_added": {
      if (state.view !== "ready") {
        return state;
      }
      const suggested = action.turn.guidance?.suggestedOutcome;
      return {
        ...state,
        pending: false,
        error: undefined,
        sessions: updateSession(state.sessions, state.activeSessionId, (session) => ({
          ...session,
          turns: [...session.turns, action.turn],
          outcome: suggested ?? session.outcome,
          updatedAt: action.turn.createdAt,
        })),
      };
    }
    case "storage_warning":
      if (state.view !== "center") {
        return state;
      }
      return { ...state, storageWarning: action.warning };
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

export function activeSession(
  state: WorkspaceState,
): SavedProblemSession | null {
  if (state.view !== "ready") {
    return null;
  }
  return (
    state.sessions.find((session) => session.id === state.activeSessionId) ??
    null
  );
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

function updateSession(
  sessions: SavedProblemSession[],
  sessionId: string,
  update: (session: SavedProblemSession) => SavedProblemSession,
): SavedProblemSession[] {
  return sessions.map((session) =>
    session.id === sessionId ? update(session) : session,
  );
}
