import { MAX_IMAGE_BYTES } from "@/features/shared/domain";
import {
  PHONE_UPLOAD_MAX_BYTES,
  PHONE_UPLOAD_MAX_LONG_SIDE,
  PHONE_UPLOAD_MIME_MESSAGE,
  PHONE_UPLOAD_PREPARE_FAILED_MESSAGE,
  PHONE_UPLOAD_RELAY_MAX_BYTES,
  PHONE_UPLOAD_REQUIRED_MESSAGE,
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
  fitPhonePhotoSize,
} from "../domain/upload";

const JPEG_QUALITIES = [0.86, 0.76, 0.66, 0.56, 0.46];

export async function preparePhonePhoto(
  file: File,
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (file.size <= 0) {
    return { ok: false, error: PHONE_UPLOAD_REQUIRED_MESSAGE };
  }
  if (file.size > PHONE_UPLOAD_MAX_BYTES) {
    return { ok: false, error: PHONE_UPLOAD_TOO_LARGE_MESSAGE };
  }
  if (file.type && !file.type.startsWith("image/")) {
    return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE };
  }

  try {
    const compressed = await compressPhonePhotoBlob(file);
    if (
      compressed.size > PHONE_UPLOAD_RELAY_MAX_BYTES ||
      compressed.size > MAX_IMAGE_BYTES
    ) {
      return { ok: false, error: PHONE_UPLOAD_PREPARE_FAILED_MESSAGE };
    }
    return {
      ok: true,
      file: new File([compressed], "phone-photo.jpg", { type: "image/jpeg" }),
    };
  } catch {
    return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE };
  }
}

export async function prepareReceivedPhonePhoto(photo: {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  imageDataUrl: string;
}): Promise<{
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  imageDataUrl: string;
}> {
  if (dataUrlByteLength(photo.imageDataUrl) <= MAX_IMAGE_BYTES) {
    return photo;
  }
  const blob = await (await fetch(photo.imageDataUrl)).blob();
  const compressed = await compressPhonePhotoBlob(blob);
  return {
    mimeType: "image/jpeg",
    imageDataUrl: await blobToDataUrl(compressed),
  };
}

async function compressPhonePhotoBlob(source: Blob): Promise<Blob> {
  const bitmap = await loadBitmap(source);
  const size = fitPhonePhotoSize(
    bitmap.width,
    bitmap.height,
    PHONE_UPLOAD_MAX_LONG_SIDE,
  );
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("canvas unavailable");
  }
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  if ("close" in bitmap && typeof bitmap.close === "function") {
    bitmap.close();
  }

  let smallest: Blob | null = null;
  for (const quality of JPEG_QUALITIES) {
    const blob = await canvasToJpeg(canvas, quality);
    if (!smallest || blob.size < smallest.size) {
      smallest = blob;
    }
    if (
      blob.size <= PHONE_UPLOAD_RELAY_MAX_BYTES &&
      blob.size <= MAX_IMAGE_BYTES
    ) {
      return blob;
    }
  }
  if (!smallest) {
    throw new Error("jpeg encode failed");
  }
  return smallest;
}

async function loadBitmap(
  source: Blob,
): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(source);
  }
  const url = URL.createObjectURL(source);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image load failed"));
    image.src = src;
  });
}

function canvasToJpeg(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("jpeg encode failed"));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("data url failed"));
    };
    reader.onerror = () => reject(new Error("data url failed"));
    reader.readAsDataURL(blob);
  });
}

function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}
