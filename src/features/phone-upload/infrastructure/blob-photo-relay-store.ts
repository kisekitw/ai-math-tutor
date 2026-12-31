import { del, get, list, put } from "@vercel/blob";
import { isImageMimeType } from "@/features/shared/domain";
import type { ImageMimeType } from "@/features/shared/domain";
import {
  comparePhotoIds,
  isPhotoExpired,
  isSessionSweepDue,
  parsePhotoId,
  parseSessionToken,
  parseShortCode,
  photoUploadedAtMs,
  type PhoneUploadSession,
  type PhotoId,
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

type SessionRecord = {
  token: string;
  shortCode: string;
  createdAtMs: number;
  expiresAtMs: number;
  closed: boolean;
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

function photoPath(token: SessionToken, photoId: PhotoId) {
  return `${PHOTO_PREFIX}/${token}/${photoId}`;
}

function photoPrefix(token: SessionToken) {
  return `${PHOTO_PREFIX}/${token}/`;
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
    typeof record.closed !== "boolean"
  ) {
    return null;
  }
  return {
    token,
    shortCode,
    createdAtMs: record.createdAtMs,
    expiresAtMs: record.expiresAtMs,
    closed: record.closed,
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

function mimeFromBytes(bytes: Uint8Array): ImageMimeType | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

async function readPhotoBytes(
  token: SessionToken,
  photoId: PhotoId,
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

function metaFromPath(
  pathname: string,
  token: SessionToken,
): StoredPhotoMeta | null {
  const prefix = photoPrefix(token);
  if (!pathname.startsWith(prefix)) {
    return null;
  }
  const photoId = parsePhotoId(pathname.slice(prefix.length));
  const uploadedAtMs = photoId ? photoUploadedAtMs(photoId) : null;
  if (!photoId || uploadedAtMs === null) {
    return null;
  }
  return {
    id: photoId,
    mimeType: "image/jpeg",
    uploadedAtMs,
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
      if (!parsePhotoId(photo.id)) {
        throw new Error("invalid photo id");
      }
      await put(photoPath(token, photo.id), Buffer.from(photo.bytes), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: photo.mimeType,
        ...blobOptions(),
      });
    },
    async listPhotos(token) {
      const blobs = await listAll(photoPrefix(token));
      return blobs
        .map((blob) => metaFromPath(blob.pathname, token))
        .filter((photo): photo is StoredPhotoMeta => photo !== null)
        .sort((left, right) => comparePhotoIds(left.id, right.id));
    },
    async getPhoto(token, photoId) {
      const parsed = parsePhotoId(photoId);
      const uploadedAtMs = parsed ? photoUploadedAtMs(parsed) : null;
      if (!parsed || uploadedAtMs === null) {
        return null;
      }
      const bytes = await readPhotoBytes(token, parsed);
      if (!bytes) {
        return null;
      }
      const mimeType = mimeFromBytes(bytes);
      if (!mimeType || !isImageMimeType(mimeType)) {
        return null;
      }
      return {
        id: parsed,
        mimeType,
        uploadedAtMs,
        bytes,
      } satisfies StoredPhoto;
    },
    async deletePhoto(token, photoId) {
      const parsed = parsePhotoId(photoId);
      if (!parsed) {
        return;
      }
      await del(photoPath(token, parsed), blobOptions());
    },
    async cleanupExpired(nowMs) {
      const blobs = await listAll(`${PREFIX}/`);
      const deletions: string[] = [];
      for (const blob of blobs) {
        if (blob.pathname.startsWith(`${PHOTO_PREFIX}/`)) {
          const photoId = parsePhotoId(blob.pathname.split("/").at(-1) ?? "");
          const uploadedAtMs = photoId ? photoUploadedAtMs(photoId) : null;
          if (uploadedAtMs !== null && isPhotoExpired(uploadedAtMs, nowMs)) {
            deletions.push(blob.pathname);
          }
          continue;
        }
        if (blob.pathname.startsWith(`${SESSION_PREFIX}/`)) {
          const session = parseSessionRecord(await readJson(blob.pathname));
          if (session && isSessionSweepDue(session, nowMs)) {
            deletions.push(blob.pathname);
            deletions.push(codePath(session.shortCode));
          }
        }
      }
      if (deletions.length > 0) {
        await del(deletions, blobOptions());
      }
    },
  };
}
