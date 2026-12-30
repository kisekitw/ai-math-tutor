import { describe, expect, test } from "vitest";
import {
  DEFAULT_CROP_RECT,
  MIN_CROP_SIZE,
  clampCropRect,
  moveCropRect,
  resizeCropRect,
} from "./crop";

describe("clampCropRect", () => {
  test("keeps a valid rect unchanged", () => {
    expect(
      clampCropRect({ x: 0.2, y: 0.3, width: 0.4, height: 0.5 }),
    ).toEqual({ x: 0.2, y: 0.3, width: 0.4, height: 0.5 });
  });

  test("clamps overflow back into the unit square", () => {
    expect(
      clampCropRect({ x: -0.2, y: 0.9, width: 0.5, height: 0.4 }),
    ).toEqual({ x: 0, y: 0.6, width: 0.5, height: 0.4 });
  });

  test("enforces the minimum crop size", () => {
    const clamped = clampCropRect({
      x: 0.4,
      y: 0.4,
      width: 0.01,
      height: 0.02,
    });
    expect(clamped.width).toBe(MIN_CROP_SIZE);
    expect(clamped.height).toBe(MIN_CROP_SIZE);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(1);
    expect(clamped.y + clamped.height).toBeLessThanOrEqual(1);
  });
});

describe("moveCropRect", () => {
  test("moves inside the image", () => {
    expect(
      moveCropRect({ x: 0.2, y: 0.2, width: 0.4, height: 0.4 }, 0.1, -0.05),
    ).toEqual({ x: 0.3, y: 0.15, width: 0.4, height: 0.4 });
  });

  test("stops at the image edges", () => {
    expect(
      moveCropRect({ x: 0.7, y: 0.1, width: 0.3, height: 0.3 }, 0.2, -0.4),
    ).toEqual({ x: 0.7, y: 0, width: 0.3, height: 0.3 });
  });
});

describe("resizeCropRect", () => {
  test("grows from the south-east corner", () => {
    expect(
      resizeCropRect(
        { x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
        "se",
        0.1,
        0.2,
      ),
    ).toEqual({ x: 0.2, y: 0.2, width: 0.4, height: 0.5 });
  });

  test("shrinks from the north-west corner without going below the minimum", () => {
    const resized = resizeCropRect(
      { x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
      "nw",
      0.25,
      0.25,
    );
    expect(resized.width).toBe(MIN_CROP_SIZE);
    expect(resized.height).toBe(MIN_CROP_SIZE);
    expect(resized.x).toBeCloseTo(0.4);
    expect(resized.y).toBeCloseTo(0.4);
  });

  test("keeps the east edge when resizing from the west", () => {
    expect(
      resizeCropRect(
        { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
        "sw",
        0.1,
        0.1,
      ),
    ).toEqual({ x: 0.3, y: 0.2, width: 0.3, height: 0.5 });
  });

  test("grows from the north-east corner", () => {
    expect(
      resizeCropRect(
        { x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
        "ne",
        0.1,
        -0.1,
      ),
    ).toEqual({ x: 0.2, y: 0.1, width: 0.4, height: 0.4 });
  });
});

test("default crop leaves a margin so handles stay on screen", () => {
  expect(DEFAULT_CROP_RECT.x).toBeGreaterThan(0);
  expect(DEFAULT_CROP_RECT.y).toBeGreaterThan(0);
  expect(DEFAULT_CROP_RECT.x + DEFAULT_CROP_RECT.width).toBeLessThan(1);
  expect(DEFAULT_CROP_RECT.y + DEFAULT_CROP_RECT.height).toBeLessThan(1);
});
