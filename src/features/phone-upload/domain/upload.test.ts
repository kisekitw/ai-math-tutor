import { describe, expect, test } from "vitest";
import {
  PHONE_UPLOAD_MAX_BYTES,
  PHONE_UPLOAD_MIME_MESSAGE,
  PHONE_UPLOAD_REQUIRED_MESSAGE,
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
  parsePhoneUploadFile,
} from "./upload";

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
