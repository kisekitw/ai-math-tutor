import { describe, expect, test } from "vitest";
import {
  PHOTO_TTL_MS,
  SESSION_TTL_MS,
  buildPhotoId,
  canAcceptPhoto,
  canFetchPhotos,
  isPhotoExpired,
  isSessionExpired,
  isSessionSweepDue,
  parseKnownPhotoIds,
  parsePhotoId,
  parsePhotoSequence,
  parseSessionToken,
  parseShortCode,
  phoneUploadStatus,
  photoExpiresAtMs,
  photoUploadedAtMs,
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
  test("accepts an ordered photo id", () => {
    expect(parsePhotoId("0000000005000-0002-A1B2C3D4E5F60718")).toBe(
      "0000000005000-0002-a1b2c3d4e5f60718",
    );
  });

  test("rejects path traversal and short ids", () => {
    expect(parsePhotoId("../etc/passwd")).toBeNull();
    expect(parsePhotoId("abcd")).toBeNull();
    expect(parsePhotoId("a1b2c3d4e5f60718")).toBeNull();
  });
});

describe("parseKnownPhotoIds", () => {
  test("keeps valid photo ids and drops traversal or duplicates", () => {
    expect(
      parseKnownPhotoIds(
        "0000000005000-0002-a1b2c3d4e5f60718,../sessions/secret,0000000005000-0002-a1b2c3d4e5f60718",
      ),
    ).toEqual(["0000000005000-0002-a1b2c3d4e5f60718"]);
    expect(parseKnownPhotoIds("")).toEqual([]);
    expect(parseKnownPhotoIds(null)).toEqual([]);
  });
});

describe("photo id order", () => {
  test("encodes upload time and sequence", () => {
    const photoId = buildPhotoId(5_000, 2, "a1b2c3d4e5f60718");
    expect(photoId).toBe("0000000005000-0002-a1b2c3d4e5f60718");
    expect(photoUploadedAtMs(photoId)).toBe(5_000);
  });

  test("falls back to sequence 1 for bad input", () => {
    expect(parsePhotoSequence("3")).toBe(3);
    expect(parsePhotoSequence("0")).toBe(1);
    expect(parsePhotoSequence("nope")).toBe(1);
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
  test("starts waiting", () => {
    expect(phoneUploadStatus(session(), 1_000)).toBe("waiting");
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

  test("closed wins over waiting", () => {
    expect(phoneUploadStatus(session({ closed: true }), 1_000)).toBe("closed");
  });
});

describe("canAcceptPhoto", () => {
  test("allows waiting sessions", () => {
    expect(canAcceptPhoto(session(), 1_000)).toBe(true);
  });

  test("rejects expired and closed sessions", () => {
    expect(canAcceptPhoto(session(), 1_000 + SESSION_TTL_MS)).toBe(false);
    expect(canAcceptPhoto(session({ closed: true }), 1_000)).toBe(false);
  });
});

describe("canFetchPhotos", () => {
  test("allows fetch after upload expiry until one hour from session create", () => {
    expect(canFetchPhotos(session(), 1_000 + SESSION_TTL_MS)).toBe(true);
    expect(canFetchPhotos(session(), 1_000 + PHOTO_TTL_MS)).toBe(false);
    expect(canFetchPhotos(session({ closed: true }), 1_000)).toBe(false);
  });
});

describe("photo expiry", () => {
  test("expires photos after one hour", () => {
    expect(photoExpiresAtMs(5_000)).toBe(5_000 + PHOTO_TTL_MS);
    expect(isPhotoExpired(5_000, 5_000 + PHOTO_TTL_MS - 1)).toBe(false);
    expect(isPhotoExpired(5_000, 5_000 + PHOTO_TTL_MS)).toBe(true);
    expect(isSessionSweepDue(session(), 1_000 + PHOTO_TTL_MS)).toBe(true);
  });
});
