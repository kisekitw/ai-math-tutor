export const SESSION_TTL_MS = 10 * 60 * 1000;
export const PHOTO_TTL_MS = 60 * 60 * 1000;
export const SHORT_CODE_LENGTH = 6;
export const SHORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const SESSION_EXPIRED_MESSAGE =
  "這個工作階段已過期，請在電腦上重新產生 QR 碼。";
export const SHORT_CODE_NOT_FOUND_MESSAGE = "找不到這個短碼，請再確認一次。";
export const SESSION_NOT_FOUND_MESSAGE =
  "找不到這個上傳工作階段，請重新掃描 QR 碼。";
export const SESSION_CLOSED_MESSAGE =
  "電腦已關閉這次上傳，請重新產生 QR 碼。";

export type SessionToken = string & { readonly __brand: "SessionToken" };
export type ShortCode = string & { readonly __brand: "ShortCode" };

export type PhoneUploadStatus = "waiting" | "received" | "expired" | "closed";

export type PhoneUploadSession = {
  token: SessionToken;
  shortCode: ShortCode;
  createdAtMs: number;
  expiresAtMs: number;
  closed: boolean;
  photoCount: number;
};

const SESSION_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const SHORT_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const PHOTO_ID_PATTERN = /^[a-f0-9]{16}$/;

export function isSessionToken(value: string): value is SessionToken {
  return SESSION_TOKEN_PATTERN.test(value);
}

export function isShortCode(value: string): value is ShortCode {
  return SHORT_CODE_PATTERN.test(value);
}

export function isPhotoId(value: string): boolean {
  return PHOTO_ID_PATTERN.test(value);
}

export function parsePhotoId(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const photoId = raw.trim().toLowerCase();
  return isPhotoId(photoId) ? photoId : null;
}

export function parseSessionToken(raw: unknown): SessionToken | null {
  if (typeof raw !== "string") {
    return null;
  }
  const token = raw.trim().toLowerCase();
  return isSessionToken(token) ? token : null;
}

export function parseShortCode(raw: unknown): ShortCode | null {
  if (typeof raw !== "string") {
    return null;
  }
  const code = raw.trim().toUpperCase();
  return isShortCode(code) ? code : null;
}

export function sessionExpiresAtMs(createdAtMs: number): number {
  return createdAtMs + SESSION_TTL_MS;
}

export function photoExpiresAtMs(uploadedAtMs: number): number {
  return uploadedAtMs + PHOTO_TTL_MS;
}

export function isSessionExpired(
  session: Pick<PhoneUploadSession, "expiresAtMs" | "closed">,
  nowMs: number,
): boolean {
  return session.closed || nowMs >= session.expiresAtMs;
}

export function isPhotoExpired(uploadedAtMs: number, nowMs: number): boolean {
  return nowMs >= photoExpiresAtMs(uploadedAtMs);
}

export function phoneUploadStatus(
  session: PhoneUploadSession,
  nowMs: number,
): PhoneUploadStatus {
  if (session.closed) {
    return "closed";
  }
  if (nowMs >= session.expiresAtMs) {
    return "expired";
  }
  if (session.photoCount > 0) {
    return "received";
  }
  return "waiting";
}

export function canAcceptPhoto(
  session: PhoneUploadSession,
  nowMs: number,
): boolean {
  const status = phoneUploadStatus(session, nowMs);
  return status === "waiting" || status === "received";
}
