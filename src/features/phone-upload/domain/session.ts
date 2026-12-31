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
export const NO_PHOTOS_YET_MESSAGE = "還沒收到照片，傳好後再按一次";
export const PHONE_SENT_MESSAGE =
  "已傳到電腦 ✓，請回電腦按 🔄 重新整理";

export type SessionToken = string & { readonly __brand: "SessionToken" };
export type ShortCode = string & { readonly __brand: "ShortCode" };
export type PhotoId = string & { readonly __brand: "PhotoId" };

export type PhoneUploadStatus = "waiting" | "expired" | "closed";

export type PhoneUploadSession = {
  token: SessionToken;
  shortCode: ShortCode;
  createdAtMs: number;
  expiresAtMs: number;
  closed: boolean;
};

const SESSION_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const SHORT_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const PHOTO_ID_PATTERN = /^(\d{13})-(\d{4})-([a-f0-9]{16})$/;

export function isSessionToken(value: string): value is SessionToken {
  return SESSION_TOKEN_PATTERN.test(value);
}

export function isShortCode(value: string): value is ShortCode {
  return SHORT_CODE_PATTERN.test(value);
}

export function isPhotoId(value: string): value is PhotoId {
  return PHOTO_ID_PATTERN.test(value);
}

export function parsePhotoId(raw: unknown): PhotoId | null {
  if (typeof raw !== "string") {
    return null;
  }
  const photoId = raw.trim().toLowerCase();
  return isPhotoId(photoId) ? photoId : null;
}

export function parseKnownPhotoIds(raw: unknown): PhotoId[] {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return [];
  }
  const ids: PhotoId[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const photoId = parsePhotoId(part);
    if (!photoId || seen.has(photoId)) {
      continue;
    }
    seen.add(photoId);
    ids.push(photoId);
  }
  return ids;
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

export function parsePhotoSequence(raw: unknown): number {
  const value =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim().length > 0
        ? Number(raw)
        : 1;
  if (!Number.isInteger(value) || value < 1 || value > 9999) {
    return 1;
  }
  return value;
}

export function buildPhotoId(
  uploadedAtMs: number,
  sequence: number,
  nonceHex: string,
): PhotoId {
  const photoId = `${String(uploadedAtMs).padStart(13, "0")}-${String(sequence).padStart(4, "0")}-${nonceHex}`;
  const parsed = parsePhotoId(photoId);
  if (!parsed) {
    throw new Error("photo id generation failed");
  }
  return parsed;
}

export function photoUploadedAtMs(photoId: string): number | null {
  const match = PHOTO_ID_PATTERN.exec(photoId);
  if (!match) {
    return null;
  }
  return Number(match[1]);
}

export function comparePhotoIds(left: string, right: string): number {
  return left.localeCompare(right);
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

export function isSessionSweepDue(
  session: Pick<PhoneUploadSession, "createdAtMs">,
  nowMs: number,
): boolean {
  return nowMs >= session.createdAtMs + PHOTO_TTL_MS;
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
  return "waiting";
}

export function canAcceptPhoto(
  session: PhoneUploadSession,
  nowMs: number,
): boolean {
  return phoneUploadStatus(session, nowMs) === "waiting";
}

export function canFetchPhotos(
  session: PhoneUploadSession,
  nowMs: number,
): boolean {
  return !session.closed && nowMs < session.createdAtMs + PHOTO_TTL_MS;
}
