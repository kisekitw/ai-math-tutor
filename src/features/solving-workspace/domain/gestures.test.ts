import { describe, expect, test } from "vitest";
import {
  classifyPointer,
  idleGesture,
  routePointer,
  wheelIntent,
} from "./gestures";

describe("classifyPointer", () => {
  test("maps pointer types and rejects a large palm contact", () => {
    expect(classifyPointer("pen", 1, 1)).toBe("pen");
    expect(classifyPointer("mouse", 1, 1)).toBe("mouse");
    expect(classifyPointer("touch", 12, 12)).toBe("touch");
    expect(classifyPointer("touch", 140, 12)).toBe("palm");
    expect(classifyPointer("touch", 12, 160)).toBe("palm");
  });

  test("treats an iPhone finger contact as touch", () => {
    expect(classifyPointer("touch", 41.8, 41.8)).toBe("touch");
    expect(classifyPointer("touch", 50, 50)).toBe("touch");
    expect(classifyPointer("touch", 83.6, 83.6)).toBe("touch");
    expect(classifyPointer("touch", 104.5, 104.5)).toBe("touch");
  });
});

describe("routePointer", () => {
  test("lets a pen or mouse draw", () => {
    const context = {
      stylusPresent: false,
      handTool: false,
      activeTouchCount: 0,
    };
    expect(routePointer("pen", context)).toBe("draw");
    expect(routePointer("mouse", context)).toBe("draw");
  });

  test("uses one finger to draw until a stylus or the hand tool is active", () => {
    expect(
      routePointer("touch", {
        stylusPresent: false,
        handTool: false,
        activeTouchCount: 1,
      }),
    ).toBe("draw");
    expect(
      routePointer("touch", {
        stylusPresent: true,
        handTool: false,
        activeTouchCount: 1,
      }),
    ).toBe("pan");
    expect(
      routePointer("touch", {
        stylusPresent: false,
        handTool: true,
        activeTouchCount: 1,
      }),
    ).toBe("pan");
  });

  test("uses two fingers to pinch and ignores a palm", () => {
    expect(
      routePointer("touch", {
        stylusPresent: true,
        handTool: false,
        activeTouchCount: 2,
      }),
    ).toBe("pinch");
    expect(
      routePointer("palm", {
        stylusPresent: true,
        handTool: false,
        activeTouchCount: 1,
      }),
    ).toBe("ignore");
  });
});

describe("wheelIntent", () => {
  test("pans on a plain wheel and zooms with Ctrl or Command", () => {
    expect(wheelIntent(false, false)).toBe("pan");
    expect(wheelIntent(true, false)).toBe("zoom");
    expect(wheelIntent(false, true)).toBe("zoom");
  });
});

test("idle gesture starts with no active pointer", () => {
  expect(idleGesture).toEqual({ mode: "idle" });
});
