import type { ImageMimeType } from "@/features/shared/domain";
import {
  SESSION_CLOSED_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  SESSION_NOT_FOUND_MESSAGE,
  SHORT_CODE_NOT_FOUND_MESSAGE,
  canAcceptPhoto,
  isPhotoExpired,
  parsePhotoId,
  parseSessionToken,
  parseShortCode,
  phoneUploadStatus,
  sessionExpiresAtMs,
  type PhoneUploadSession,
  type PhoneUploadStatus,
} from "../domain/session";
import {
  PHONE_UPLOAD_MIME_MESSAGE,
  detectImageMimeType,
  parsePhoneUploadFile,
} from "../domain/upload";
import { createPhotoId, createSessionToken, createShortCode } from "./ids";
import type { PhotoRelayStore } from "./photo-relay-store";

export type RelayClock = {
  nowMs: () => number;
  randomBytes: (size: number) => Uint8Array;
};

export type CreatedSession = {
  token: string;
  shortCode: string;
  expiresAtMs: number;
  uploadPath: string;
};

export type DeliveredPhoto = {
  id: string;
  mimeType: ImageMimeType;
};

export type DeliveredPhotoBytes = DeliveredPhoto & {
  imageDataUrl: string;
};

function bytesToDataUrl(mimeType: ImageMimeType, bytes: Uint8Array): string {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}

async function uniqueShortCode(
  store: PhotoRelayStore,
  randomBytes: (size: number) => Uint8Array,
  nowMs: number,
): Promise<PhoneUploadSession["shortCode"]> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const shortCode = createShortCode(randomBytes);
    const existing = await store.getSessionByShortCode(shortCode);
    if (!existing || !canAcceptPhoto(existing, nowMs)) {
      return shortCode;
    }
  }
  throw new Error("short code allocation failed");
}

export async function createPhoneUploadSession(
  store: PhotoRelayStore,
  clock: RelayClock,
): Promise<CreatedSession> {
  const nowMs = clock.nowMs();
  await store.cleanupExpired(nowMs);
  const session: PhoneUploadSession = {
    token: createSessionToken(clock.randomBytes),
    shortCode: await uniqueShortCode(store, clock.randomBytes, nowMs),
    createdAtMs: nowMs,
    expiresAtMs: sessionExpiresAtMs(nowMs),
    closed: false,
    photoCount: 0,
  };
  await store.createSession(session);
  return {
    token: session.token,
    shortCode: session.shortCode,
    expiresAtMs: session.expiresAtMs,
    uploadPath: `/phone-upload/${session.token}`,
  };
}

export async function lookupPhoneUploadShortCode(
  store: PhotoRelayStore,
  rawShortCode: unknown,
  nowMs: number,
): Promise<
  | { ok: true; token: string; uploadPath: string }
  | { ok: false; error: string; status: number }
> {
  const shortCode = parseShortCode(rawShortCode);
  if (!shortCode) {
    return { ok: false, error: SHORT_CODE_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSessionByShortCode(shortCode);
  if (!session) {
    return { ok: false, error: SHORT_CODE_NOT_FOUND_MESSAGE, status: 404 };
  }
  const status = phoneUploadStatus(session, nowMs);
  if (status === "expired") {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }
  if (status === "closed") {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }
  return {
    ok: true,
    token: session.token,
    uploadPath: `/phone-upload/${session.token}`,
  };
}

export async function readPhoneUploadSession(
  store: PhotoRelayStore,
  rawToken: unknown,
  nowMs: number,
): Promise<
  | { ok: true; status: PhoneUploadStatus; shortCode: string }
  | { ok: false; error: string; status: number }
> {
  const token = parseSessionToken(rawToken);
  if (!token) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const status = phoneUploadStatus(session, nowMs);
  if (status === "expired") {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }
  if (status === "closed") {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }
  return { ok: true, status, shortCode: session.shortCode };
}

export async function submitPhoneUploadPhoto(
  store: PhotoRelayStore,
  clock: RelayClock,
  rawToken: unknown,
  file: { mimeType: unknown; bytes: Uint8Array },
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const parsedFile = parsePhoneUploadFile({
    mimeType: file.mimeType,
    byteLength: file.bytes.byteLength,
  });
  if (!parsedFile.ok) {
    return { ok: false, error: parsedFile.error, status: 400 };
  }
  const detectedMimeType = detectImageMimeType(file.bytes);
  if (!detectedMimeType || detectedMimeType !== parsedFile.value.mimeType) {
    return { ok: false, error: PHONE_UPLOAD_MIME_MESSAGE, status: 400 };
  }

  const token = parseSessionToken(rawToken);
  if (!token) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }

  const nowMs = clock.nowMs();
  if (!canAcceptPhoto(session, nowMs)) {
    const status = phoneUploadStatus(session, nowMs);
    return {
      ok: false,
      error:
        status === "closed" ? SESSION_CLOSED_MESSAGE : SESSION_EXPIRED_MESSAGE,
      status: 410,
    };
  }

  await store.addPhoto(token, {
    id: createPhotoId(clock.randomBytes),
    mimeType: detectedMimeType,
    bytes: file.bytes,
    uploadedAtMs: nowMs,
    sequence: session.photoCount + 1,
  });
  await store.saveSession({
    ...session,
    photoCount: session.photoCount + 1,
  });
  return { ok: true };
}

export async function pollPhoneUploadPhotos(
  store: PhotoRelayStore,
  rawToken: unknown,
  nowMs: number,
): Promise<
  | { ok: true; status: PhoneUploadStatus; photos: DeliveredPhoto[] }
  | { ok: false; error: string; status: number }
> {
  const token = parseSessionToken(rawToken);
  if (!token) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }

  const photos = await store.listPhotoMetas(token);
  const delivered: DeliveredPhoto[] = [];
  for (const photo of photos) {
    if (isPhotoExpired(photo.uploadedAtMs, nowMs)) {
      await store.deletePhoto(token, photo.id);
      continue;
    }
    delivered.push({
      id: photo.id,
      mimeType: photo.mimeType,
    });
  }

  const status = phoneUploadStatus(session, nowMs);
  if (status === "expired" && delivered.length === 0) {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }
  if (status === "closed" && delivered.length === 0) {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }

  return {
    ok: true,
    status: status === "waiting" && delivered.length > 0 ? "received" : status,
    photos: delivered,
  };
}

export async function readPhoneUploadPhoto(
  store: PhotoRelayStore,
  rawToken: unknown,
  rawPhotoId: unknown,
  nowMs: number,
): Promise<
  | { ok: true; photo: DeliveredPhotoBytes }
  | { ok: false; error: string; status: number }
> {
  const token = parseSessionToken(rawToken);
  const photoId = parsePhotoId(rawPhotoId);
  if (!token || !photoId) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const status = phoneUploadStatus(session, nowMs);
  if (status === "expired") {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }
  if (status === "closed") {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }

  const photo = await store.getPhoto(token, photoId);
  if (!photo || isPhotoExpired(photo.uploadedAtMs, nowMs)) {
    if (photo) {
      await store.deletePhoto(token, photo.id);
    }
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  if (!photo.delivered) {
    await store.markPhotoDelivered(token, photo.id);
  }
  return {
    ok: true,
    photo: {
      id: photo.id,
      mimeType: photo.mimeType,
      imageDataUrl: bytesToDataUrl(photo.mimeType, photo.bytes),
    },
  };
}

export async function closePhoneUploadSession(
  store: PhotoRelayStore,
  rawToken: unknown,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const token = parseSessionToken(rawToken);
  if (!token) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  await store.saveSession({ ...session, closed: true });
  const photos = await store.listPhotos(token);
  for (const photo of photos) {
    await store.deletePhoto(token, photo.id);
  }
  return { ok: true };
}

export async function expirePhoneUploadSessionForTest(
  store: PhotoRelayStore,
  rawToken: unknown,
  nowMs: number,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const token = parseSessionToken(rawToken);
  if (!token) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  const session = await store.getSession(token);
  if (!session) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }
  await store.saveSession({ ...session, expiresAtMs: nowMs });
  return { ok: true };
}
