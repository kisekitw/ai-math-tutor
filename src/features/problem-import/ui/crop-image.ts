import { MAX_IMAGE_BYTES } from "@/features/shared/domain";
import type { CropRect, ImageMimeType } from "@/features/shared/domain";
import { clampCropRect } from "../domain/crop";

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

export async function stackCroppedRegions(
  regions: Array<{ imageDataUrl: string; cropRect: CropRect }>,
  maxDimension = 1600,
): Promise<{ imageDataUrl: string; mimeType: ImageMimeType }> {
  if (regions.length === 0) {
    throw new Error("no regions to stack");
  }
  if (regions.length === 1) {
    return cropImageToDataUrl(
      regions[0]!.imageDataUrl,
      regions[0]!.cropRect,
      maxDimension,
    );
  }

  const pieces = [];
  for (const region of regions) {
    const cropped = await cropImageToDataUrl(
      region.imageDataUrl,
      region.cropRect,
      maxDimension,
    );
    pieces.push(await loadImage(cropped.imageDataUrl));
  }

  const width = Math.max(...pieces.map((image) => image.naturalWidth), 1);
  const height = pieces.reduce((sum, image) => sum + image.naturalHeight, 0);
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("crop canvas unavailable");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  let offsetY = 0;
  for (const image of pieces) {
    const drawWidth = Math.round(image.naturalWidth * scale);
    const drawHeight = Math.round(image.naturalHeight * scale);
    context.drawImage(image, 0, offsetY, drawWidth, drawHeight);
    offsetY += drawHeight;
  }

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

