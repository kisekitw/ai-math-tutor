import { isPhotoExpired } from "../domain/session";
import type {
  PhoneUploadSession,
  SessionToken,
  ShortCode,
} from "../domain/session";
import type {
  PhotoRelayStore,
  StoredPhoto,
} from "../application/photo-relay-store";

type MemoryState = {
  sessions: Map<string, PhoneUploadSession>;
  codes: Map<string, SessionToken>;
  photos: Map<string, StoredPhoto[]>;
};

const globalStore = globalThis as typeof globalThis & {
  __aiMathTutorPhoneRelay?: MemoryState;
};

function state(): MemoryState {
  if (!globalStore.__aiMathTutorPhoneRelay) {
    globalStore.__aiMathTutorPhoneRelay = {
      sessions: new Map(),
      codes: new Map(),
      photos: new Map(),
    };
  }
  return globalStore.__aiMathTutorPhoneRelay;
}

export function resetMemoryPhotoRelayStore() {
  globalStore.__aiMathTutorPhoneRelay = {
    sessions: new Map(),
    codes: new Map(),
    photos: new Map(),
  };
}

export function createMemoryPhotoRelayStore(): PhotoRelayStore {
  return {
    async createSession(session) {
      const memory = state();
      memory.sessions.set(session.token, session);
      memory.codes.set(session.shortCode, session.token);
      memory.photos.set(session.token, []);
    },
    async getSession(token) {
      return state().sessions.get(token) ?? null;
    },
    async getSessionByShortCode(shortCode: ShortCode) {
      const token = state().codes.get(shortCode);
      if (!token) {
        return null;
      }
      return state().sessions.get(token) ?? null;
    },
    async saveSession(session) {
      state().sessions.set(session.token, session);
    },
    async addPhoto(token, photo) {
      const photos = state().photos.get(token) ?? [];
      photos.push({ ...photo, delivered: false });
      state().photos.set(token, photos);
    },
    async listPhotos(token) {
      return [...(state().photos.get(token) ?? [])];
    },
    async listPhotoMetas(token) {
      return (state().photos.get(token) ?? []).map((photo) => ({
        id: photo.id,
        mimeType: photo.mimeType,
        uploadedAtMs: photo.uploadedAtMs,
        sequence: photo.sequence,
        delivered: photo.delivered,
      }));
    },
    async getPhoto(token, photoId) {
      return (
        (state().photos.get(token) ?? []).find((photo) => photo.id === photoId) ??
        null
      );
    },
    async markPhotoDelivered(token, photoId) {
      const photos = state().photos.get(token) ?? [];
      state().photos.set(
        token,
        photos.map((photo) =>
          photo.id === photoId ? { ...photo, delivered: true } : photo,
        ),
      );
    },
    async deletePhoto(token, photoId) {
      const photos = state().photos.get(token) ?? [];
      state().photos.set(
        token,
        photos.filter((photo) => photo.id !== photoId),
      );
    },
    async cleanupExpired(nowMs) {
      const memory = state();
      for (const [token, photos] of memory.photos) {
        memory.photos.set(
          token,
          photos.filter((photo) => !isPhotoExpired(photo.uploadedAtMs, nowMs)),
        );
      }
    },
  };
}
