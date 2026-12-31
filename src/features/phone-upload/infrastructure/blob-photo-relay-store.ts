import { del, get, list, put } from "@vercel/blob";
import { isImageMimeType } from "@/features/shared/domain";
import type { ImageMimeType } from "@/features/shared/domain";
import {
  isPhotoExpired,
  parseSessionToken,
  parseShortCode,
  type PhoneUploadSession,
  type SessionToken,
  type ShortCode,
} from "../domain/session";
import type {
  PhotoRelayStore,
  StoredPhoto,
} from "../application/photo-relay-store";

const PREFIX = "phone-upload";
const SESSION_PREFIX = `${PREFIX}/sessions`;
const CODE_PREFIX = `${PREFIX}/codes`;
const PHOTO_PREFIX = `${PREFIX}/photos`;

type SessionRecord = {
  token: string;
  shortCode: string;
  createdAtMs: number;
  expiresAtMs: number;
  closed: boolean;
  photoCount: number;
};

type PhotoMeta = {
  id: string;
  mimeType: ImageMimeType;
  uploadedAtMs: number;
  sequence: number;
  delivered: boolean;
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

function photoMetaPath(token: SessionToken, photoId: string) {
  return `${PHOTO_PREFIX}/${token}/${photoId}.json`;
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

async function readPhoto(
  token: SessionToken,
  photoId: string,
): Promise<StoredPhoto | null> {
  const metaRaw = await readJson(photoMetaPath(token, photoId));
  if (typeof metaRaw !== "object" || metaRaw === null) {
    return null;
  }
  const meta = metaRaw as PhotoMeta;
  if (
    typeof meta.id !== "string" ||
    !isImageMimeType(meta.mimeType) ||
    typeof meta.uploadedAtMs !== "number" ||
    typeof meta.sequence !== "number" ||
    typeof meta.delivered !== "boolean"
  ) {
    return null;
  }
  const result = await get(photoPath(token, photoId), {
    access: "private",
    useCache: false,
    ...blobOptions(),
  });
  if (!result || result.statusCode !== 200) {
    return null;
  }
  const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
  return {
    id: meta.id,
    mimeType: meta.mimeType,
    bytes,
    uploadedAtMs: meta.uploadedAtMs,
    sequence: meta.sequence,
    delivered: meta.delivered,
  };
}

export function createBlobPhotoRelayStore(): PhotoRelayStore {
  return {
    async createSession(session) {
      await writeJson(sessionPath(session.token), session);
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
      await writeJson(sessionPath(session.token), session);
    },
    async addPhoto(token, photo) {
      await put(photoPath(token, photo.id), Buffer.from(photo.bytes), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: photo.mimeType,
        ttlDays: 1,
        ...blobOptions(),
      });
      await writeJson(photoMetaPath(token, photo.id), {
        id: photo.id,
        mimeType: photo.mimeType,
        uploadedAtMs: photo.uploadedAtMs,
        sequence: photo.sequence,
        delivered: false,
      } satisfies PhotoMeta);
    },
    async listPhotos(token) {
      const blobs = await listAll(`${PHOTO_PREFIX}/${token}/`);
      const ids = blobs
        .map((blob) => blob.pathname.split("/").at(-1) ?? "")
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.slice(0, -".json".length));
      const photos: StoredPhoto[] = [];
      for (const id of ids) {
        const photo = await readPhoto(token, id);
        if (photo) {
          photos.push(photo);
        }
      }
      return photos.sort((left, right) => left.sequence - right.sequence);
    },
    async markPhotoDelivered(token, photoId) {
      const photo = await readPhoto(token, photoId);
      if (!photo) {
        return;
      }
      await writeJson(photoMetaPath(token, photoId), {
        id: photo.id,
        mimeType: photo.mimeType,
        uploadedAtMs: photo.uploadedAtMs,
        sequence: photo.sequence,
        delivered: true,
      } satisfies PhotoMeta);
    },
    async deletePhoto(token, photoId) {
      await del(
        [photoPath(token, photoId), photoMetaPath(token, photoId)],
        blobOptions(),
      );
    },
    async cleanupExpired(nowMs) {
      const blobs = await listAll(`${PHOTO_PREFIX}/`);
      const metaBlobs = blobs.filter((blob) => blob.pathname.endsWith(".json"));
      for (const blob of metaBlobs) {
        const raw = await readJson(blob.pathname);
        if (typeof raw !== "object" || raw === null) {
          continue;
        }
        const uploadedAtMs = (raw as { uploadedAtMs?: unknown }).uploadedAtMs;
        if (typeof uploadedAtMs !== "number" || !isPhotoExpired(uploadedAtMs, nowMs)) {
          continue;
        }
        const photoPathname = blob.pathname.slice(0, -".json".length);
        await del([blob.pathname, photoPathname], blobOptions());
      }
    },
  };
}
