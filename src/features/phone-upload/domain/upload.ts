import { isImageMimeType, MAX_IMAGE_BYTES } from "@/features/shared/domain";
import type { ImageMimeType, ParseResult } from "@/features/shared/domain";

export const PHONE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const PHONE_UPLOAD_MAX_LONG_SIDE = 2048;
export const PHONE_UPLOAD_RELAY_MAX_BYTES = 3 * 1024 * 1024;
export const PHONE_UPLOAD_MIME_MESSAGE = "只支援圖片檔。請上傳 JPG、PNG 或 WebP。";
export const PHONE_UPLOAD_TOO_LARGE_MESSAGE = "圖片不可超過 10MB。";
export const PHONE_UPLOAD_REQUIRED_MESSAGE = "請選擇要傳到電腦的照片。";
export const PHONE_UPLOAD_PREPARE_FAILED_MESSAGE =
  "無法處理這張照片，請改用 JPG、PNG 或重新拍攝。";

export function parsePhoneUploadFile(input: {
  mimeType: unknown;
  byteLength: unknown;
}): ParseResult<{ mimeType: ImageMimeType; byteLength: number }> {
  if (typeof input.byteLength !== "number" || !Number.isFinite(input.byteLength)) {
    return { ok: false, error: PHONE_UPLOAD_REQUIRED_MESSAGE };
  }
  if (input.byteLength <= 0) {
    return { ok: false, error: PHONE_UPLOAD_REQUIRED_MESSAGE };
  }
  if (typeof input.mimeType !== "string" || input.mimeType.length === 0) {
    return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE };
  }

  const mimeType =
    input.mimeType === "image/jpg" ? "image/jpeg" : input.mimeType;
  if (!isImageMimeType(mimeType)) {
    return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE };
  }
  if (input.byteLength > PHONE_UPLOAD_MAX_BYTES) {
    return { ok: false, error: PHONE_UPLOAD_TOO_LARGE_MESSAGE };
  }

  return {
    ok: true,
    value: { mimeType, byteLength: input.byteLength },
  };
}

export function detectImageMimeType(bytes: Uint8Array): ImageMimeType | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function fitPhonePhotoSize(
  width: number,
  height: number,
  maxLongSide = PHONE_UPLOAD_MAX_LONG_SIDE,
): { width: number; height: number } {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const longSide = Math.max(safeWidth, safeHeight);
  if (longSide <= maxLongSide) {
    return { width: safeWidth, height: safeHeight };
  }
  const scale = maxLongSide / longSide;
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

export function phonePhotoFitsImport(byteLength: number): boolean {
  return byteLength > 0 && byteLength <= MAX_IMAGE_BYTES;
}

export function phonePhotoFitsRelay(byteLength: number): boolean {
  return byteLength > 0 && byteLength <= PHONE_UPLOAD_RELAY_MAX_BYTES;
}
