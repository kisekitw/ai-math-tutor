import type { ImageMimeType } from "./types";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TOO_LARGE_MESSAGE = "圖片不可超過 5MB。";
export const IMAGE_MIME_MESSAGE = "只支援 JPG、PNG 或 WebP 圖片。";
export const IMAGE_REQUIRED_MESSAGE = "請上傳數學題圖片。";
export const IMAGE_INVALID_MESSAGE = "圖片資料格式不正確。";
export const GUIDE_TEXT_REQUIRED_MESSAGE =
  "請先在計算紙寫下算式、輸入答案，或上傳紙本算式照片。";
export const GUIDE_PAYLOAD_MESSAGE = "引導請求格式不正確。";
export const MODEL_RESPONSE_MESSAGE = "家教回覆格式不正確，請再試一次。";
export const SETTINGS_INVALID_MESSAGE = "AI 設定格式不正確。";
export const MODELS_RESPONSE_MESSAGE = "可用模型清單格式不正確。";

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const DATA_URL_PATTERN =
  /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export function isImageMimeType(value: string): value is ImageMimeType {
  return value === "image/png" || value === "image/jpeg" || value === "image/webp";
}

export function decodedBase64ByteLength(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function parseImageDataUrl(
  imageDataUrl: unknown,
  mimeTypeHint?: unknown,
): ParseResult<{ imageDataUrl: string; mimeType: ImageMimeType; byteLength: number }> {
  if (typeof imageDataUrl !== "string" || imageDataUrl.length === 0) {
    return { ok: false, error: IMAGE_REQUIRED_MESSAGE };
  }

  const match = DATA_URL_PATTERN.exec(imageDataUrl);
  if (!match) {
    if (imageDataUrl.startsWith("data:image/")) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
    return { ok: false, error: IMAGE_INVALID_MESSAGE };
  }

  const mimeType = match[1];
  const base64 = match[2];
  if (!isImageMimeType(mimeType)) {
    return { ok: false, error: IMAGE_MIME_MESSAGE };
  }

  if (typeof mimeTypeHint === "string" && mimeTypeHint.length > 0) {
    const normalizedHint =
      mimeTypeHint === "image/jpg" ? "image/jpeg" : mimeTypeHint;
    if (!isImageMimeType(normalizedHint)) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
    if (normalizedHint !== mimeType) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
  }

  const byteLength = decodedBase64ByteLength(base64);
  if (byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: IMAGE_TOO_LARGE_MESSAGE };
  }

  return { ok: true, value: { imageDataUrl, mimeType, byteLength } };
}
