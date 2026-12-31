import {
  comparePhotoIds,
  isPhotoExpired,
  isSessionSweepDue,
  type PhoneUploadSession,
  type PhotoId,
  type SessionToken,
  type ShortCode,
} from "../domain/session";
import type {
  PhotoRelayStore,
  StoredPhoto,
} from "../application/photo-relay-store";

export type RelayOpCounts = {
  put: number;
  list: number;
  get: number;
  del: number;
};

type MemoryState = {
  sessions: Map<string, PhoneUploadSession>;
  codes: Map<string, SessionToken>;
  photos: Map<string, StoredPhoto[]>;
  ops: RelayOpCounts;
};

const globalStore = globalThis as typeof globalThis & {
  __aiMathTutorPhoneRelay?: MemoryState;
};

function emptyOps(): RelayOpCounts {
  return { put: 0, list: 0, get: 0, del: 0 };
}

function state(): MemoryState {
  if (!globalStore.__aiMathTutorPhoneRelay) {
    globalStore.__aiMathTutorPhoneRelay = {
      sessions: new Map(),
      codes: new Map(),
      photos: new Map(),
      ops: emptyOps(),
    };
  }
  return globalStore.__aiMathTutorPhoneRelay;
}

function count(kind: keyof RelayOpCounts) {
  state().ops[kind] += 1;
}

export function resetMemoryPhotoRelayStore() {
  globalStore.__aiMathTutorPhoneRelay = {
    sessions: new Map(),
    codes: new Map(),
    photos: new Map(),
    ops: emptyOps(),
  };
}

export function readMemoryPhotoRelayOpCounts(): RelayOpCounts {
  return { ...state().ops };
}

export function resetMemoryPhotoRelayOpCounts() {
  state().ops = emptyOps();
}

export function createMemoryPhotoRelayStore(): PhotoRelayStore {
  return {
    async createSession(session) {
      const memory = state();
      count("put");
      memory.sessions.set(session.token, session);
      count("put");
      memory.codes.set(session.shortCode, session.token);
      memory.photos.set(session.token, []);
    },
    async getSession(token) {
      count("get");
      return state().sessions.get(token) ?? null;
    },
    async getSessionByShortCode(shortCode: ShortCode) {
      count("get");
      const token = state().codes.get(shortCode);
      if (!token) {
        return null;
      }
      count("get");
      return state().sessions.get(token) ?? null;
    },
    async saveSession(session) {
      count("put");
      state().sessions.set(session.token, session);
    },
    async addPhoto(token, photo) {
      count("put");
      const photos = state().photos.get(token) ?? [];
      photos.push(photo);
      photos.sort((left, right) => comparePhotoIds(left.id, right.id));
      state().photos.set(token, photos);
    },
    async listPhotos(token) {
      count("list");
      return (state().photos.get(token) ?? []).map((photo) => ({
        id: photo.id,
        mimeType: photo.mimeType,
        uploadedAtMs: photo.uploadedAtMs,
      }));
    },
    async getPhoto(token, photoId: PhotoId) {
      count("get");
      return (
        (state().photos.get(token) ?? []).find((photo) => photo.id === photoId) ??
        null
      );
    },
    async deletePhoto(token, photoId: PhotoId) {
      count("del");
      const photos = state().photos.get(token) ?? [];
      state().photos.set(
        token,
        photos.filter((photo) => photo.id !== photoId),
      );
    },
    async cleanupExpired(nowMs) {
      count("list");
      const memory = state();
      for (const [token, photos] of memory.photos) {
        const remaining = photos.filter(
          (photo) => !isPhotoExpired(photo.uploadedAtMs, nowMs),
        );
        for (const photo of photos) {
          if (isPhotoExpired(photo.uploadedAtMs, nowMs)) {
            count("del");
          }
        }
        memory.photos.set(token, remaining);
      }
      for (const session of [...memory.sessions.values()]) {
        if (!isSessionSweepDue(session, nowMs)) {
          continue;
        }
        count("del");
        memory.sessions.delete(session.token);
        memory.codes.delete(session.shortCode);
        memory.photos.delete(session.token);
      }
    },
  };
}
