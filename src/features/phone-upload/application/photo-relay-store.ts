import type { ImageMimeType } from "@/features/shared/domain";
import type {
  PhoneUploadSession,
  SessionToken,
  ShortCode,
} from "../domain/session";

export type StoredPhotoMeta = {
  id: string;
  mimeType: ImageMimeType;
  uploadedAtMs: number;
  sequence: number;
  delivered: boolean;
};

export type StoredPhoto = StoredPhotoMeta & {
  bytes: Uint8Array;
};

export type PhotoRelayStore = {
  createSession(session: PhoneUploadSession): Promise<void>;
  getSession(token: SessionToken): Promise<PhoneUploadSession | null>;
  getSessionByShortCode(shortCode: ShortCode): Promise<PhoneUploadSession | null>;
  saveSession(session: PhoneUploadSession): Promise<void>;
  addPhoto(
    token: SessionToken,
    photo: Omit<StoredPhoto, "delivered">,
  ): Promise<void>;
  listPhotos(token: SessionToken): Promise<StoredPhoto[]>;
  listPhotoMetas(token: SessionToken): Promise<StoredPhotoMeta[]>;
  getPhoto(token: SessionToken, photoId: string): Promise<StoredPhoto | null>;
  markPhotoDelivered(token: SessionToken, photoId: string): Promise<void>;
  deletePhoto(token: SessionToken, photoId: string): Promise<void>;
  cleanupExpired(nowMs: number): Promise<void>;
};
