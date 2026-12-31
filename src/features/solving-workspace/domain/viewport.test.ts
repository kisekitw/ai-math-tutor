import { describe, expect, test } from "vitest";
import {
  MAX_SCALE,
  MIN_SCALE,
  SHEET_HEIGHT,
  SHEET_WIDTH,
  clampScale,
  clampViewport,
  coverViewport,
  fitViewport,
  isSheetFullyVisible,
  isSheetPointVisible,
  panBy,
  pinchViewport,
  screenToSheet,
  sheetToScreen,
  wheelZoomScale,
  zoomAt,
  type Viewport,
} from "./viewport";

const view = { width: 400, height: 600 };
const sheet = { width: SHEET_WIDTH, height: SHEET_HEIGHT };

describe("clampScale", () => {
  test("keeps scale inside 50% to 400%", () => {
    expect(MIN_SCALE).toBe(0.5);
    expect(MAX_SCALE).toBe(4);
    expect(clampScale(0.5)).toBe(0.5);
    expect(clampScale(1)).toBe(1);
    expect(clampScale(4)).toBe(4);
    expect(clampScale(0.2)).toBe(0.5);
    expect(clampScale(8)).toBe(4);
    expect(clampScale(Number.NaN)).toBe(0.5);
  });
});

describe("coordinate mapping", () => {
  test("round-trips screen and sheet points", () => {
    const viewport: Viewport = { scale: 2, offsetX: 10, offsetY: 20 };
    const sheetPoint = { x: 30, y: 40 };
    const screen = sheetToScreen(viewport, sheetPoint);
    expect(screen).toEqual({ x: 70, y: 100 });
    expect(screenToSheet(viewport, screen)).toEqual(sheetPoint);
  });

  test("uses the minimum scale when the stored scale is zero", () => {
    expect(
      screenToSheet({ scale: 0, offsetX: 0, offsetY: 0 }, { x: 10, y: 20 }),
    ).toEqual({ x: 20, y: 40 });
  });
});

describe("fitViewport", () => {
  test("fits the whole bounded sheet and centers it", () => {
    const fitted = fitViewport(view, sheet);
    expect(fitted.scale).toBeCloseTo(400 / SHEET_WIDTH);
    expect(isSheetFullyVisible(fitted, view, sheet)).toBe(true);
    const topLeft = sheetToScreen(fitted, { x: 0, y: 0 });
    const bottomRight = sheetToScreen(fitted, {
      x: SHEET_WIDTH,
      y: SHEET_HEIGHT,
    });
    expect(topLeft.x).toBeGreaterThanOrEqual(0);
    expect(bottomRight.x).toBeLessThanOrEqual(view.width);
    expect(topLeft.y).toBeGreaterThanOrEqual(-0.01);
    expect(bottomRight.y).toBeLessThanOrEqual(view.height + 0.01);
  });

  test("treats a zero view size as 1px so fit still returns a viewport", () => {
    const fitted = fitViewport({ width: 0, height: 0 }, sheet);
    expect(fitted.scale).toBeGreaterThan(0);
  });
});

describe("coverViewport", () => {
  test("fills the view with the bounded sheet", () => {
    const covered = coverViewport(view, sheet);
    expect(covered.scale).toBeGreaterThanOrEqual(MIN_SCALE);
    expect(covered.scale).toBeLessThanOrEqual(MAX_SCALE);
    const topLeft = sheetToScreen(covered, { x: 0, y: 0 });
    const bottomRight = sheetToScreen(covered, {
      x: SHEET_WIDTH,
      y: SHEET_HEIGHT,
    });
    expect(topLeft.x).toBeLessThanOrEqual(0);
    expect(topLeft.y).toBeLessThanOrEqual(0);
    expect(bottomRight.x).toBeGreaterThanOrEqual(view.width);
    expect(bottomRight.y).toBeGreaterThanOrEqual(view.height);
  });
});

describe("zoomAt", () => {
  test("zooms around the anchor and clamps to 50% through 400%", () => {
    const start = fitViewport({ width: 720, height: 960 }, sheet);
    const zoomed = zoomAt(start, 2, { x: 360, y: 480 }, { width: 720, height: 960 }, sheet);
    expect(zoomed.scale).toBe(2);
    expect(zoomAt(start, 9, { x: 0, y: 0 }, view, sheet).scale).toBe(4);
    expect(zoomAt(start, 0.1, { x: 0, y: 0 }, view, sheet).scale).toBe(0.5);
  });
});

describe("pinchViewport", () => {
  test("scales by the finger-distance ratio and follows the midpoint", () => {
    const start: Viewport = { scale: 1, offsetX: 0, offsetY: 0 };
    const pinched = pinchViewport(
      start,
      { x: 100, y: 100 },
      { x: 120, y: 110 },
      50,
      100,
      { width: 720, height: 960 },
      sheet,
    );
    expect(pinched.scale).toBe(2);
    expect(pinched.offsetX).toBe(-80);
    expect(pinched.offsetY).toBe(-90);
  });

  test("keeps the current scale when the previous distance is zero", () => {
    const start: Viewport = { scale: 1.5, offsetX: 0, offsetY: 0 };
    expect(
      pinchViewport(
        start,
        { x: 10, y: 10 },
        { x: 10, y: 10 },
        0,
        40,
        { width: 720, height: 960 },
        sheet,
      ).scale,
    ).toBe(1.5);
  });
});

describe("panBy and clampViewport", () => {
  test("pans a zoomed sheet and stops at the sheet edge", () => {
    const zoomed: Viewport = { scale: 2, offsetX: 0, offsetY: 0 };
    const panned = panBy(zoomed, -80, -40, view, sheet);
    expect(panned.offsetX).toBe(-80);
    expect(panned.offsetY).toBe(-40);
    const blocked = panBy(zoomed, 40, 40, view, sheet);
    expect(blocked.offsetX).toBe(0);
    expect(blocked.offsetY).toBe(0);
  });

  test("centers the sheet when it is smaller than the view", () => {
    const fitted = fitViewport(view, sheet);
    expect(clampViewport({ ...fitted, offsetX: 80, offsetY: 90 }, view, sheet)).toEqual(
      fitted,
    );
  });
});

describe("wheelZoomScale", () => {
  test("zooms in on negative delta and out on positive delta", () => {
    expect(wheelZoomScale(1, -10)).toBeCloseTo(1.1);
    expect(wheelZoomScale(1, 10)).toBeCloseTo(1 / 1.1);
    expect(wheelZoomScale(4, -10)).toBe(4);
    expect(wheelZoomScale(0.5, 10)).toBe(0.5);
  });
});

describe("visibility helpers", () => {
  test("reports whether a sheet point is on screen", () => {
    const viewport: Viewport = { scale: 1, offsetX: 0, offsetY: 0 };
    expect(isSheetPointVisible(viewport, view, { x: 10, y: 10 })).toBe(true);
    expect(isSheetPointVisible(viewport, view, { x: 500, y: 10 })).toBe(false);
    expect(isSheetFullyVisible(viewport, view, sheet)).toBe(false);
  });
});
