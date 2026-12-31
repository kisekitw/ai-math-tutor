import { del, get, list, put } from "@vercel/blob";
import { isImageMimeType } from "@/features/shared/domain";
import type { ImageMimeType } from "@/features/shared/domain";
import {
  isPhotoExpired,
  isPhotoId,
  parseSessionToken,
  parseShortCode,
  type PhoneUploadSession,
  type SessionToken,
  type ShortCode,
} from "../domain/session";
import type {
  PhotoRelayStore,
  StoredPhoto,
  StoredPhotoMeta,
} from "../application/photo-relay-store";

const PREFIX = "phone-upload";
const SESSION_PREFIX = `${PREFIX}/sessions`;
const CODE_PREFIX = `${PREFIX}/codes`;
const PHOTO_PREFIX = `${PREFIX}/photos`;

type PhotoMeta = {
  id: string;
  mimeType: ImageMimeType;
  uploadedAtMs: number;
  sequence: number;
  delivered: boolean;
};

type SessionRecord = {
  token: string;
  shortCode: string;
  createdAtMs: number;
  expiresAtMs: number;
  closed: boolean;
  photoCount: number;
  photos: PhotoMeta[];
};

function blobOptions() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return token ? { token } : {};
}

function sessionPath(token: SessionToken) {
  return `${SESSION_PREFIX}/${token}.json`;
}

function codePath(shortCode: ShortCode) {
  return `${CODE_PREFIX}/${shortCode}.json`;
}

function photoPath(token: SessionToken, photoId: string) {
  return `${PHOTO_PREFIX}/${token}/${photoId}`;
}

async function readJson(pathname: string): Promise<unknown> {
  const result = await get(pathname, {
    access: "private",
    useCache: false,
    ...blobOptions(),
  });
  if (!result || result.statusCode !== 200) {
    return null;
  }
  const text = await new Response(result.stream).text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function writeJson(pathname: string, value: unknown) {
  await put(pathname, JSON.stringify(value), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    ttlDays: 1,
    ...blobOptions(),
  });
}

function parsePhotoMeta(raw: unknown): PhotoMeta | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const meta = raw as PhotoMeta;
  if (
    typeof meta.id !== "string" ||
    !isPhotoId(meta.id) ||
    !isImageMimeType(meta.mimeType) ||
    typeof meta.uploadedAtMs !== "number" ||
    typeof meta.sequence !== "number" ||
    typeof meta.delivered !== "boolean"
  ) {
    return null;
  }
  return {
    id: meta.id,
    mimeType: meta.mimeType,
    uploadedAtMs: meta.uploadedAtMs,
    sequence: meta.sequence,
    delivered: meta.delivered,
  };
}

function parsePhotoIndex(raw: unknown): PhotoMeta[] {
  if (typeof raw !== "object" || raw === null || !("photos" in raw)) {
    return [];
  }
  const photos = (raw as { photos: unknown }).photos;
  if (!Array.isArray(photos)) {
    return [];
  }
  return photos
    .map(parsePhotoMeta)
    .filter((photo): photo is PhotoMeta => photo !== null)
    .sort((left, right) => left.sequence - right.sequence);
}

function parseSessionRecord(raw: unknown): PhoneUploadSession | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const record = raw as SessionRecord;
  const token = parseSessionToken(record.token);
  const shortCode = parseShortCode(record.shortCode);
  if (
    !token ||
    !shortCode ||
    typeof record.createdAtMs !== "number" ||
    typeof record.expiresAtMs !== "number" ||
    typeof record.closed !== "boolean" ||
    typeof record.photoCount !== "number"
  ) {
    return null;
  }
  return {
    token,
    shortCode,
    createdAtMs: record.createdAtMs,
    expiresAtMs: record.expiresAtMs,
    closed: record.closed,
    photoCount: record.photoCount,
  };
}

async function readSessionRecord(
  token: SessionToken,
): Promise<SessionRecord | null> {
  const raw = await readJson(sessionPath(token));
  const session = parseSessionRecord(raw);
  if (!session) {
    return null;
  }
  return { ...session, photos: parsePhotoIndex(raw) };
}

async function writeSessionRecord(record: SessionRecord) {
  await writeJson(sessionPath(record.token as SessionToken), record);
}

async function listAll(prefix: string) {
  const blobs = [];
  let cursor: string | undefined;
  do {
    const page = await list({
      prefix,
      cursor,
      ...blobOptions(),
    });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

async function readPhotoBytes(
  token: SessionToken,
  photoId: string,
): Promise<Uint8Array | null> {
  const result = await get(photoPath(token, photoId), {
    access: "private",
    useCache: false,
    ...blobOptions(),
  });
  if (!result || result.statusCode !== 200) {
    return null;
  }
  return new Uint8Array(await new Response(result.stream).arrayBuffer());
}

async function readStoredPhoto(
  token: SessionToken,
  meta: PhotoMeta,
): Promise<StoredPhoto | null> {
  const bytes = await readPhotoBytes(token, meta.id);
  if (!bytes) {
    return null;
  }
  return { ...meta, bytes };
}

export function createBlobPhotoRelayStore(): PhotoRelayStore {
  return {
    async createSession(session) {
      await writeSessionRecord({ ...session, photos: [] });
      await writeJson(codePath(session.shortCode), { token: session.token });
    },
    async getSession(token) {
      return parseSessionRecord(await readJson(sessionPath(token)));
    },
    async getSessionByShortCode(shortCode) {
      const raw = await readJson(codePath(shortCode));
      if (typeof raw !== "object" || raw === null || !("token" in raw)) {
        return null;
      }
      const token = parseSessionToken((raw as { token: unknown }).token);
      if (!token) {
        return null;
      }
      return parseSessionRecord(await readJson(sessionPath(token)));
    },
    async saveSession(session) {
      const current = await readSessionRecord(session.token);
      await writeSessionRecord({
        ...session,
        photos: current?.photos ?? [],
      });
    },
    async addPhoto(token, photo) {
      if (!isPhotoId(photo.id)) {
        throw new Error("invalid photo id");
      }
      await put(photoPath(token, photo.id), Buffer.from(photo.bytes), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: photo.mimeType,
        ttlDays: 1,
        ...blobOptions(),
      });
      const current = await readSessionRecord(token);
      if (!current) {
        return;
      }
      const photos = current.photos.filter((item) => item.id !== photo.id);
      photos.push({
        id: photo.id,
        mimeType: photo.mimeType,
        uploadedAtMs: photo.uploadedAtMs,
        sequence: photo.sequence,
        delivered: false,
      });
      await writeSessionRecord({ ...current, photos });
    },
    async listPhotos(token) {
      const current = await readSessionRecord(token);
      if (!current) {
        return [];
      }
      const photos: StoredPhoto[] = [];
      for (const meta of current.photos) {
        const photo = await readStoredPhoto(token, meta);
        if (photo) {
          photos.push(photo);
        }
      }
      return photos;
    },
    async listPhotoMetas(token) {
      const current = await readSessionRecord(token);
      return (current?.photos ?? []) as StoredPhotoMeta[];
    },
    async getPhoto(token, photoId) {
      if (!isPhotoId(photoId)) {
        return null;
      }
      const current = await readSessionRecord(token);
      const meta = current?.photos.find((photo) => photo.id === photoId);
      if (!meta) {
        return null;
      }
      return readStoredPhoto(token, meta);
    },
    async markPhotoDelivered(token, photoId) {
      if (!isPhotoId(photoId)) {
        return;
      }
      const current = await readSessionRecord(token);
      if (!current) {
        return;
      }
      await writeSessionRecord({
        ...current,
        photos: current.photos.map((photo) =>
          photo.id === photoId ? { ...photo, delivered: true } : photo,
        ),
      });
    },
    async deletePhoto(token, photoId) {
      if (!isPhotoId(photoId)) {
        return;
      }
      await del(photoPath(token, photoId), blobOptions());
      const current = await readSessionRecord(token);
      if (!current) {
        return;
      }
      await writeSessionRecord({
        ...current,
        photos: current.photos.filter((photo) => photo.id !== photoId),
      });
    },
    async cleanupExpired(nowMs) {
      const blobs = await listAll(`${SESSION_PREFIX}/`);
      for (const blob of blobs) {
        const raw = await readJson(blob.pathname);
        const session = parseSessionRecord(raw);
        if (!session) {
          continue;
        }
        const photos = parsePhotoIndex(raw);
        for (const photo of photos) {
          if (!isPhotoExpired(photo.uploadedAtMs, nowMs)) {
            continue;
          }
          await del(photoPath(session.token, photo.id), blobOptions());
        }
        const remaining = photos.filter(
          (photo) => !isPhotoExpired(photo.uploadedAtMs, nowMs),
        );
        if (remaining.length !== photos.length) {
          await writeSessionRecord({ ...session, photos: remaining });
        }
      }
    },
  };
}
