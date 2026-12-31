import { describe, expect, test } from "vitest";
import {
  clampElapsedSeconds,
  formatElapsedSeconds,
  incrementElapsedSeconds,
  parseElapsedSeconds,
} from "./timer";

describe("formatElapsedSeconds", () => {
  test("formats whole seconds as MM:SS", () => {
    expect(formatElapsedSeconds(0)).toBe("00:00");
    expect(formatElapsedSeconds(5)).toBe("00:05");
    expect(formatElapsedSeconds(65)).toBe("01:05");
    expect(formatElapsedSeconds(600)).toBe("10:00");
    expect(formatElapsedSeconds(3599)).toBe("59:59");
  });

  test("clamps negative, NaN, and infinite values to 00:00", () => {
    expect(formatElapsedSeconds(-3)).toBe("00:00");
    expect(formatElapsedSeconds(Number.NaN)).toBe("00:00");
    expect(formatElapsedSeconds(Number.POSITIVE_INFINITY)).toBe("00:00");
    expect(formatElapsedSeconds(12.9)).toBe("00:12");
  });
});

describe("incrementElapsedSeconds", () => {
  test("adds one second after clamping invalid input", () => {
    expect(incrementElapsedSeconds(0)).toBe(1);
    expect(incrementElapsedSeconds(41)).toBe(42);
    expect(incrementElapsedSeconds(-8)).toBe(1);
    expect(incrementElapsedSeconds(Number.NaN)).toBe(1);
  });
});

describe("clampElapsedSeconds and parseElapsedSeconds", () => {
  test("keeps finite non-negative seconds", () => {
    expect(clampElapsedSeconds(9.2)).toBe(9);
    expect(parseElapsedSeconds(15)).toBe(15);
  });

  test("defaults missing or invalid stored values to 0", () => {
    expect(parseElapsedSeconds(undefined)).toBe(0);
    expect(parseElapsedSeconds("12")).toBe(0);
    expect(parseElapsedSeconds(-1)).toBe(0);
    expect(clampElapsedSeconds(-0.2)).toBe(0);
  });
});
