import type { PhotoRelayStore } from "../application/photo-relay-store";
import { createBlobPhotoRelayStore } from "./blob-photo-relay-store";
import { createMemoryPhotoRelayStore } from "./memory-photo-relay-store";

export const PHONE_UPLOAD_UNCONFIGURED_MESSAGE =
  "尚未設定手機上傳儲存。請設定 BLOB_READ_WRITE_TOKEN，或啟用 TUTOR_TEST_MODE=1。";

export function resolvePhotoRelayStore(
  env: NodeJS.Dict<string>,
): { ok: true; store: PhotoRelayStore } | { ok: false; error: string } {
  if (env.TUTOR_TEST_MODE === "1") {
    return { ok: true, store: createMemoryPhotoRelayStore() };
  }
  if (env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID || env.VERCEL_OIDC_TOKEN) {
    return { ok: true, store: createBlobPhotoRelayStore() };
  }
  return { ok: false, error: PHONE_UPLOAD_UNCONFIGURED_MESSAGE };
}

export function createRelayClock() {
  return {
    nowMs: () => Date.now(),
    randomBytes: (size: number) => {
      const bytes = new Uint8Array(size);
      crypto.getRandomValues(bytes);
      return bytes;
    },
  };
}
