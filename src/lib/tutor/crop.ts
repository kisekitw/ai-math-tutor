import type { CropCorner, CropRect, ImageMimeType } from "./types";
import { MAX_IMAGE_BYTES } from "./schema";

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

export async function cropImageToDataUrl(
  imageDataUrl: string,
  cropRect: CropRect,
  maxDimension = 1600,
): Promise<{ imageDataUrl: string; mimeType: ImageMimeType }> {
  const image = await loadImage(imageDataUrl);
  const rect = clampCropRect(cropRect);
  const sourceX = Math.round(rect.x * image.naturalWidth);
  const sourceY = Math.round(rect.y * image.naturalHeight);
  const sourceWidth = Math.max(
    1,
    Math.round(rect.width * image.naturalWidth),
  );
  const sourceHeight = Math.max(
    1,
    Math.round(rect.height * image.naturalHeight),
  );

  const scale = Math.min(
    1,
    maxDimension / Math.max(sourceWidth, sourceHeight),
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("crop canvas unavailable");
  }
  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    width,
    height,
  );

  const png = canvas.toDataURL("image/png");
  if (dataUrlByteLength(png) <= MAX_IMAGE_BYTES) {
    return { imageDataUrl: png, mimeType: "image/png" };
  }

  for (const quality of [0.86, 0.72, 0.58, 0.44]) {
    const jpeg = canvas.toDataURL("image/jpeg", quality);
    if (dataUrlByteLength(jpeg) <= MAX_IMAGE_BYTES) {
      return { imageDataUrl: jpeg, mimeType: "image/jpeg" };
    }
  }

  throw new Error("cropped image too large");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundUnit(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image load failed"));
    image.src = src;
  });
}

function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}
