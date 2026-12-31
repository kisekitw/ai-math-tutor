import { describe, expect, test } from "vitest";
import {
  PHOTO_TTL_MS,
  SESSION_TTL_MS,
  canAcceptPhoto,
  isPhotoExpired,
  isSessionExpired,
  parsePhotoId,
  parseSessionToken,
  parseShortCode,
  phoneUploadStatus,
  photoExpiresAtMs,
  sessionExpiresAtMs,
  type PhoneUploadSession,
  type SessionToken,
  type ShortCode,
} from "./session";

const token = "a".repeat(64) as SessionToken;
const shortCode = "ABC234" as ShortCode;

function session(
  overrides: Partial<PhoneUploadSession> = {},
): PhoneUploadSession {
  return {
    token,
    shortCode,
    createdAtMs: 1_000,
    expiresAtMs: 1_000 + SESSION_TTL_MS,
    closed: false,
    photoCount: 0,
    ...overrides,
  };
}

describe("parseSessionToken", () => {
  test("accepts a 64-character hex token", () => {
    expect(parseSessionToken("A".repeat(64))).toBe("a".repeat(64));
  });

  test("rejects a short or non-hex token", () => {
    expect(parseSessionToken("abc")).toBeNull();
    expect(parseSessionToken("g".repeat(64))).toBeNull();
    expect(parseSessionToken(12)).toBeNull();
  });
});

describe("parsePhotoId", () => {
  test("accepts a 16-character hex photo id", () => {
    expect(parsePhotoId("A1B2C3D4E5F60718")).toBe("a1b2c3d4e5f60718");
  });

  test("rejects path traversal and short ids", () => {
    expect(parsePhotoId("../etc/passwd")).toBeNull();
    expect(parsePhotoId("abcd")).toBeNull();
    expect(parsePhotoId("g".repeat(16))).toBeNull();
  });
});

describe("parseShortCode", () => {
  test("normalizes a 6-character code", () => {
    expect(parseShortCode(" abc234 ")).toBe("ABC234");
  });

  test("rejects ambiguous or wrong-length codes", () => {
    expect(parseShortCode("ABC23")).toBeNull();
    expect(parseShortCode("ABC10O")).toBeNull();
    expect(parseShortCode(null)).toBeNull();
  });
});

describe("phoneUploadStatus", () => {
  test("starts waiting and becomes received after a photo", () => {
    expect(phoneUploadStatus(session(), 1_000)).toBe("waiting");
    expect(phoneUploadStatus(session({ photoCount: 2 }), 1_000)).toBe(
      "received",
    );
  });

  test("expires at the 10 minute boundary", () => {
    expect(sessionExpiresAtMs(1_000)).toBe(1_000 + SESSION_TTL_MS);
    expect(phoneUploadStatus(session(), 1_000 + SESSION_TTL_MS)).toBe(
      "expired",
    );
    expect(isSessionExpired(session(), 1_000 + SESSION_TTL_MS - 1)).toBe(
      false,
    );
  });

  test("closed wins over received", () => {
    expect(
      phoneUploadStatus(session({ closed: true, photoCount: 1 }), 1_000),
    ).toBe("closed");
  });
});

describe("canAcceptPhoto", () => {
  test("allows waiting and received sessions", () => {
    expect(canAcceptPhoto(session(), 1_000)).toBe(true);
    expect(canAcceptPhoto(session({ photoCount: 1 }), 1_000)).toBe(true);
  });

  test("rejects expired and closed sessions", () => {
    expect(canAcceptPhoto(session(), 1_000 + SESSION_TTL_MS)).toBe(false);
    expect(canAcceptPhoto(session({ closed: true }), 1_000)).toBe(false);
  });
});

describe("photo expiry", () => {
  test("expires photos after one hour", () => {
    expect(photoExpiresAtMs(5_000)).toBe(5_000 + PHOTO_TTL_MS);
    expect(isPhotoExpired(5_000, 5_000 + PHOTO_TTL_MS - 1)).toBe(false);
    expect(isPhotoExpired(5_000, 5_000 + PHOTO_TTL_MS)).toBe(true);
  });
});
