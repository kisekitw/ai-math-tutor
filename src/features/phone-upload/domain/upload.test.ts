import { describe, expect, test } from "vitest";
import {
  PHONE_UPLOAD_MAX_BYTES,
  PHONE_UPLOAD_MAX_LONG_SIDE,
  PHONE_UPLOAD_MIME_MESSAGE,
  PHONE_UPLOAD_REQUIRED_MESSAGE,
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
  detectImageMimeType,
  fitPhonePhotoSize,
  parsePhoneUploadFile,
  phonePhotoFitsImport,
  phonePhotoFitsRelay,
} from "./upload";

const PNG_MAGIC = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const JPEG_MAGIC = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_MAGIC = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("parsePhoneUploadFile", () => {
  test("accepts jpeg, png, and webp within 10MB", () => {
    expect(
      parsePhoneUploadFile({ mimeType: "image/jpeg", byteLength: 12 }),
    ).toEqual({
      ok: true,
      value: { mimeType: "image/jpeg", byteLength: 12 },
    });
    expect(
      parsePhoneUploadFile({ mimeType: "image/jpg", byteLength: 12 }),
    ).toEqual({
      ok: true,
      value: { mimeType: "image/jpeg", byteLength: 12 },
    });
    expect(
      parsePhoneUploadFile({
        mimeType: "image/png",
        byteLength: PHONE_UPLOAD_MAX_BYTES,
      }),
    ).toMatchObject({ ok: true });
  });

  test("rejects missing files, non-images, and files over 10MB", () => {
    expect(parsePhoneUploadFile({ mimeType: "image/png", byteLength: 0 })).toEqual(
      { ok: false, error: PHONE_UPLOAD_REQUIRED_MESSAGE },
    );
    expect(
      parsePhoneUploadFile({ mimeType: "text/plain", byteLength: 12 }),
    ).toEqual({ ok: false, error: PHONE_UPLOAD_MIME_MESSAGE });
    expect(
      parsePhoneUploadFile({
        mimeType: "image/jpeg",
        byteLength: PHONE_UPLOAD_MAX_BYTES + 1,
      }),
    ).toEqual({ ok: false, error: PHONE_UPLOAD_TOO_LARGE_MESSAGE });
  });
});

describe("detectImageMimeType", () => {
  test("reads png, jpeg, and webp magic bytes", () => {
    expect(detectImageMimeType(PNG_MAGIC)).toBe("image/png");
    expect(detectImageMimeType(JPEG_MAGIC)).toBe("image/jpeg");
    expect(detectImageMimeType(WEBP_MAGIC)).toBe("image/webp");
  });

  test("rejects spoofed or truncated payloads", () => {
    expect(detectImageMimeType(Uint8Array.from([1, 2, 3]))).toBeNull();
    expect(
      detectImageMimeType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])),
    ).toBeNull();
  });
});

describe("fitPhonePhotoSize", () => {
  test("keeps images already within the long-side limit", () => {
    expect(fitPhonePhotoSize(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });

  test("scales the long side down to 2048px", () => {
    expect(fitPhonePhotoSize(4096, 3072)).toEqual({
      width: PHONE_UPLOAD_MAX_LONG_SIDE,
      height: 1536,
    });
  });
});

describe("phone photo size gates", () => {
  test("accepts relay and import sizes the crop flow can use", () => {
    expect(phonePhotoFitsRelay(3 * 1024 * 1024)).toBe(true);
    expect(phonePhotoFitsImport(5 * 1024 * 1024)).toBe(true);
  });

  test("rejects empty or oversized relay and import payloads", () => {
    expect(phonePhotoFitsRelay(0)).toBe(false);
    expect(phonePhotoFitsRelay(3 * 1024 * 1024 + 1)).toBe(false);
    expect(phonePhotoFitsImport(5 * 1024 * 1024 + 1)).toBe(false);
  });
});
