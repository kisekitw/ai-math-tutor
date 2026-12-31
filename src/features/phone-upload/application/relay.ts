import type { ImageMimeType } from "@/features/shared/domain";
import {
  SESSION_CLOSED_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  SESSION_NOT_FOUND_MESSAGE,
  SHORT_CODE_NOT_FOUND_MESSAGE,
  canAcceptPhoto,
  canFetchPhotos,
  comparePhotoIds,
  isPhotoExpired,
  parseKnownPhotoIds,
  parsePhotoId,
  parsePhotoSequence,
  parseSessionToken,
  parseShortCode,
  phoneUploadStatus,
  photoUploadedAtMs,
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
  file: { mimeType: unknown; bytes: Uint8Array; sequence?: unknown },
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

  const photoId = createPhotoId(
    clock.randomBytes,
    nowMs,
    parsePhotoSequence(file.sequence),
  );
  await store.addPhoto(token, {
    id: photoId,
    mimeType: detectedMimeType,
    bytes: file.bytes,
    uploadedAtMs: nowMs,
  });
  return { ok: true };
}

export async function fetchPhoneUploadPhotos(
  store: PhotoRelayStore,
  rawToken: unknown,
  nowMs: number,
  includeBytes = false,
  knownPhotoIdsRaw: unknown = "",
): Promise<
  | { ok: true; photos: Array<DeliveredPhoto | DeliveredPhotoBytes> }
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
  if (session.closed) {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }
  if (!canFetchPhotos(session, nowMs)) {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }

  const photos = (await store.listPhotos(token))
    .filter((photo) => !isPhotoExpired(photo.uploadedAtMs, nowMs))
    .sort((left, right) => comparePhotoIds(left.id, right.id));

  if (!includeBytes) {
    return {
      ok: true,
      photos: photos.map((photo) => ({
        id: photo.id,
        mimeType: photo.mimeType,
      })),
    };
  }

  const knownPhotoIds = new Set(parseKnownPhotoIds(knownPhotoIdsRaw));
  const loaded: Array<DeliveredPhoto | DeliveredPhotoBytes> = [];
  for (const meta of photos) {
    if (knownPhotoIds.has(meta.id)) {
      loaded.push({
        id: meta.id,
        mimeType: meta.mimeType,
      });
      continue;
    }
    const photo = await store.getPhoto(token, meta.id);
    if (!photo) {
      continue;
    }
    loaded.push({
      id: photo.id,
      mimeType: photo.mimeType,
      imageDataUrl: bytesToDataUrl(photo.mimeType, photo.bytes),
    });
  }
  return { ok: true, photos: loaded };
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
  if (session.closed) {
    return { ok: false, error: SESSION_CLOSED_MESSAGE, status: 410 };
  }
  if (!canFetchPhotos(session, nowMs)) {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, status: 410 };
  }
  const uploadedAtMs = photoUploadedAtMs(photoId);
  if (uploadedAtMs === null || isPhotoExpired(uploadedAtMs, nowMs)) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
  }

  const photo = await store.getPhoto(token, photoId);
  if (!photo) {
    return { ok: false, error: SESSION_NOT_FOUND_MESSAGE, status: 404 };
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
