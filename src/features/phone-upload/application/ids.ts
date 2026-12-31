import {
  SHORT_CODE_ALPHABET,
  SHORT_CODE_LENGTH,
  buildPhotoId,
  parseSessionToken,
  parseShortCode,
  type PhotoId,
  type SessionToken,
  type ShortCode,
} from "../domain/session";

export function createSessionToken(
  randomBytes: (size: number) => Uint8Array,
): SessionToken {
  const bytes = randomBytes(32);
  const token = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const parsed = parseSessionToken(token);
  if (!parsed) {
    throw new Error("session token generation failed");
  }
  return parsed;
}

export function createShortCode(
  randomBytes: (size: number) => Uint8Array,
): ShortCode {
  const bytes = randomBytes(SHORT_CODE_LENGTH);
  const code = Array.from(bytes, (byte) => {
    return SHORT_CODE_ALPHABET[byte % SHORT_CODE_ALPHABET.length];
  }).join("");
  const parsed = parseShortCode(code);
  if (!parsed) {
    throw new Error("short code generation failed");
  }
  return parsed;
}

export function createPhotoId(
  randomBytes: (size: number) => Uint8Array,
  uploadedAtMs: number,
  sequence: number,
): PhotoId {
  const nonceHex = Array.from(randomBytes(8), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return buildPhotoId(uploadedAtMs, sequence, nonceHex);
}
