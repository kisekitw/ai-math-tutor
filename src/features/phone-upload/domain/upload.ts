import { isImageMimeType } from "@/features/shared/domain";
import type { ImageMimeType, ParseResult } from "@/features/shared/domain";

export const PHONE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const PHONE_UPLOAD_MIME_MESSAGE = "只支援圖片檔。請上傳 JPG、PNG 或 WebP。";
export const PHONE_UPLOAD_TOO_LARGE_MESSAGE = "圖片不可超過 10MB。";
export const PHONE_UPLOAD_REQUIRED_MESSAGE = "請選擇要傳到電腦的照片。";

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
