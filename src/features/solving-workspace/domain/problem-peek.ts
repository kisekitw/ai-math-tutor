export const FULLSCREEN_NARROW_MAX_WIDTH = 767;
export const PROBLEM_PEEK_HOLD_MS = 350;

export type ProblemPeekState =
  | { status: "closed" }
  | { status: "open" }
  | { status: "peeking" };

export type ProblemPeekAction =
  | { type: "toggle" }
  | { type: "dismiss" }
  | { type: "peek_start" }
  | { type: "peek_end" };

export type FullscreenChrome = "phone" | "wide";

export const closedProblemPeek: ProblemPeekState = { status: "closed" };

export function isProblemCardVisible(state: ProblemPeekState): boolean {
  return state.status === "open" || state.status === "peeking";
}

export function fullscreenChromeForWidth(width: number): FullscreenChrome {
  return width <= FULLSCREEN_NARROW_MAX_WIDTH ? "phone" : "wide";
}

export function problemPeekReducer(
  state: ProblemPeekState,
  action: ProblemPeekAction,
): ProblemPeekState {
  switch (action.type) {
    case "toggle":
      if (state.status === "peeking") {
        return state;
      }
      return state.status === "open" ? closedProblemPeek : { status: "open" };
    case "dismiss":
      return closedProblemPeek;
    case "peek_start":
      return state.status === "closed" ? { status: "peeking" } : state;
    case "peek_end":
      return state.status === "peeking" ? closedProblemPeek : state;
  }
}
