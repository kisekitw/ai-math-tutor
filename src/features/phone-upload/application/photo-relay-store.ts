import type { ImageMimeType } from "@/features/shared/domain";
import type {
  PhoneUploadSession,
  PhotoId,
  SessionToken,
  ShortCode,
} from "../domain/session";

export type StoredPhotoMeta = {
  id: PhotoId;
  mimeType: ImageMimeType;
  uploadedAtMs: number;
};

export type StoredPhoto = StoredPhotoMeta & {
  bytes: Uint8Array;
};

export type PhotoRelayStore = {
  createSession(session: PhoneUploadSession): Promise<void>;
  getSession(token: SessionToken): Promise<PhoneUploadSession | null>;
  getSessionByShortCode(shortCode: ShortCode): Promise<PhoneUploadSession | null>;
  saveSession(session: PhoneUploadSession): Promise<void>;
  addPhoto(token: SessionToken, photo: StoredPhoto): Promise<void>;
  listPhotos(token: SessionToken): Promise<StoredPhotoMeta[]>;
  getPhoto(token: SessionToken, photoId: PhotoId): Promise<StoredPhoto | null>;
  deletePhoto(token: SessionToken, photoId: PhotoId): Promise<void>;
  cleanupExpired(nowMs: number): Promise<void>;
};
