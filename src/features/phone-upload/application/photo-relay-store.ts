import type { ImageMimeType } from "@/features/shared/domain";
import type {
  PhoneUploadSession,
  SessionToken,
  ShortCode,
} from "../domain/session";

export type StoredPhoto = {
  id: string;
  mimeType: ImageMimeType;
  bytes: Uint8Array;
  uploadedAtMs: number;
  sequence: number;
  delivered: boolean;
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
  markPhotoDelivered(token: SessionToken, photoId: string): Promise<void>;
  deletePhoto(token: SessionToken, photoId: string): Promise<void>;
  cleanupExpired(nowMs: number): Promise<void>;
};
