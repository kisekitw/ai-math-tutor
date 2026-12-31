import { describe, expect, test } from "vitest";
import {
  FULLSCREEN_NARROW_MAX_WIDTH,
  PROBLEM_PEEK_HOLD_MS,
  closedProblemPeek,
  fullscreenChromeForWidth,
  isProblemCardVisible,
  problemPeekReducer,
  type ProblemPeekState,
} from "./problem-peek";

const openPeek: ProblemPeekState = { status: "open" };
const peeking: ProblemPeekState = { status: "peeking" };

describe("problemPeekReducer", () => {
  test("starts closed with the card hidden", () => {
    expect(closedProblemPeek).toEqual({ status: "closed" });
    expect(isProblemCardVisible(closedProblemPeek)).toBe(false);
    expect(PROBLEM_PEEK_HOLD_MS).toBe(350);
  });

  test("toggle opens a closed card and closes an open card", () => {
    const opened = problemPeekReducer(closedProblemPeek, { type: "toggle" });
    expect(opened).toEqual({ status: "open" });
    expect(isProblemCardVisible(opened)).toBe(true);
    expect(problemPeekReducer(opened, { type: "toggle" })).toEqual({
      status: "closed",
    });
  });

  test("toggle ignores peeking so a hold release does not pin the card", () => {
    expect(problemPeekReducer(peeking, { type: "toggle" })).toBe(peeking);
  });

  test("peek_start shows the card only from closed", () => {
    const started = problemPeekReducer(closedProblemPeek, { type: "peek_start" });
    expect(started).toEqual({ status: "peeking" });
    expect(isProblemCardVisible(started)).toBe(true);
    expect(problemPeekReducer(openPeek, { type: "peek_start" })).toBe(openPeek);
    expect(problemPeekReducer(peeking, { type: "peek_start" })).toBe(peeking);
  });

  test("peek_end hides only a peeking card", () => {
    expect(problemPeekReducer(peeking, { type: "peek_end" })).toEqual({
      status: "closed",
    });
    expect(problemPeekReducer(openPeek, { type: "peek_end" })).toBe(openPeek);
    expect(problemPeekReducer(closedProblemPeek, { type: "peek_end" })).toBe(
      closedProblemPeek,
    );
  });

  test("dismiss closes open, peeking, and already closed cards", () => {
    expect(problemPeekReducer(openPeek, { type: "dismiss" })).toEqual({
      status: "closed",
    });
    expect(problemPeekReducer(peeking, { type: "dismiss" })).toEqual({
      status: "closed",
    });
    expect(problemPeekReducer(closedProblemPeek, { type: "dismiss" })).toBe(
      closedProblemPeek,
    );
  });
});

describe("fullscreenChromeForWidth", () => {
  test("treats phone widths as phone chrome and wider widths as wide chrome", () => {
    expect(FULLSCREEN_NARROW_MAX_WIDTH).toBe(767);
    expect(fullscreenChromeForWidth(390)).toBe("phone");
    expect(fullscreenChromeForWidth(767)).toBe("phone");
    expect(fullscreenChromeForWidth(768)).toBe("wide");
    expect(fullscreenChromeForWidth(1280)).toBe("wide");
  });
});
