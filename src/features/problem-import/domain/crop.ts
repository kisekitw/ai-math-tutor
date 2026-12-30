import type { CropCorner, CropRect } from "@/features/shared/domain";

export const MIN_CROP_SIZE = 0.1;

export const DEFAULT_CROP_RECT: CropRect = {
  x: 0.08,
  y: 0.08,
  width: 0.84,
  height: 0.84,
};

export const FULL_CROP_RECT: CropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export function clampCropRect(
  rect: CropRect,
  minSize = MIN_CROP_SIZE,
): CropRect {
  const width = roundUnit(clamp(rect.width, minSize, 1));
  const height = roundUnit(clamp(rect.height, minSize, 1));
  const x = roundUnit(clamp(rect.x, 0, 1 - width));
  const y = roundUnit(clamp(rect.y, 0, 1 - height));
  return { x, y, width, height };
}

export function moveCropRect(
  rect: CropRect,
  dx: number,
  dy: number,
): CropRect {
  const current = clampCropRect(rect);
  return clampCropRect({
    ...current,
    x: current.x + dx,
    y: current.y + dy,
  });
}

export function resizeCropRect(
  rect: CropRect,
  corner: CropCorner,
  dx: number,
  dy: number,
  minSize = MIN_CROP_SIZE,
): CropRect {
  const current = clampCropRect(rect, minSize);
  const right = current.x + current.width;
  const bottom = current.y + current.height;

  let x = current.x;
  let y = current.y;
  let width = current.width;
  let height = current.height;

  if (corner === "nw" || corner === "sw") {
    x = clamp(current.x + dx, 0, right - minSize);
    width = right - x;
  } else {
    width = clamp(current.width + dx, minSize, 1 - current.x);
  }

  if (corner === "nw" || corner === "ne") {
    y = clamp(current.y + dy, 0, bottom - minSize);
    height = bottom - y;
  } else {
    height = clamp(current.height + dy, minSize, 1 - current.y);
  }

  return clampCropRect({ x, y, width, height }, minSize);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundUnit(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
