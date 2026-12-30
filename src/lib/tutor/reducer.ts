import type {
  ProblemAsset,
  ProblemOutcome,
  TutorTurn,
  WorkspaceState,
} from "./types";

export const initialWorkspaceState: WorkspaceState = { phase: "empty" };

export type WorkspaceAction =
  | { type: "import_started"; previewUrl: string }
  | { type: "import_failed"; error: string }
  | { type: "import_succeeded"; problem: ProblemAsset; sessionId: string }
  | { type: "reset" }
  | { type: "request_started" }
  | { type: "request_failed"; error: string }
  | { type: "student_turn_added"; turn: TutorTurn }
  | { type: "tutor_turn_added"; turn: TutorTurn }
  | { type: "outcome_set"; outcome: ProblemOutcome };

export function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  switch (action.type) {
    case "import_started":
      return { phase: "importing", previewUrl: action.previewUrl };
    case "import_failed":
      return { phase: "empty", error: action.error };
    case "import_succeeded":
      return {
        phase: "ready",
        sessionId: action.sessionId,
        problem: action.problem,
        turns: [],
        outcome: "in_progress",
        pending: false,
      };
    case "reset":
      return { phase: "empty" };
    case "request_started":
      if (state.phase !== "ready") {
        return state;
      }
      return { ...state, pending: true, error: undefined };
    case "request_failed":
      if (state.phase !== "ready") {
        return state;
      }
      return { ...state, pending: false, error: action.error };
    case "student_turn_added":
      if (state.phase !== "ready") {
        return state;
      }
      return {
        ...state,
        turns: [...state.turns, action.turn],
        pending: true,
        error: undefined,
      };
    case "tutor_turn_added": {
      if (state.phase !== "ready") {
        return state;
      }
      const suggested = action.turn.guidance?.suggestedOutcome;
      return {
        ...state,
        turns: [...state.turns, action.turn],
        pending: false,
        error: undefined,
        outcome: suggested ?? state.outcome,
      };
    }
    case "outcome_set":
      if (state.phase !== "ready") {
        return state;
      }
      return { ...state, outcome: action.outcome };
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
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
