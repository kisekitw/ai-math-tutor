import { beforeEach, describe, expect, test } from "vitest";
import { SESSION_TTL_MS, parseSessionToken } from "../domain/session";
import {
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
} from "../domain/upload";
import {
  createMemoryPhotoRelayStore,
  resetMemoryPhotoRelayStore,
} from "../infrastructure/memory-photo-relay-store";
import {
  closePhoneUploadSession,
  createPhoneUploadSession,
  expirePhoneUploadSessionForTest,
  lookupPhoneUploadShortCode,
  pollPhoneUploadPhotos,
  submitPhoneUploadPhoto,
} from "./relay";

function clock(nowMs: number) {
  let current = nowMs;
  return {
    nowMs: () => current,
    randomBytes: (() => {
      let nonce = 3;
      return (size: number) =>
        Uint8Array.from({ length: size }, (_, i) => {
          nonce += 1;
          return (nonce + i) % 256;
        });
    })(),
    advance(ms: number) {
      current += ms;
    },
  };
}

describe("phone upload relay", () => {
  beforeEach(() => {
    resetMemoryPhotoRelayStore();
  });

  test("creates an unguessable session and accepts two photos in order", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(1_000);
    const created = await createPhoneUploadSession(store, time);
    expect(created.token).toMatch(/^[a-f0-9]{64}$/);
    expect(created.shortCode).toMatch(/^[A-Z0-9]{6}$/);

    const first = await submitPhoneUploadPhoto(store, time, created.token, {
      mimeType: "image/png",
      bytes: Uint8Array.from([1, 2, 3]),
    });
    const second = await submitPhoneUploadPhoto(store, time, created.token, {
      mimeType: "image/jpeg",
      bytes: Uint8Array.from([4, 5, 6]),
    });
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });

    const polled = await pollPhoneUploadPhotos(store, created.token, time.nowMs());
    expect(polled.ok).toBe(true);
    if (!polled.ok) {
      throw new Error("expected photos");
    }
    expect(polled.photos).toHaveLength(2);
    expect(polled.photos[0]?.mimeType).toBe("image/png");
    expect(polled.photos[1]?.mimeType).toBe("image/jpeg");

    const secondPoll = await pollPhoneUploadPhotos(
      store,
      created.token,
      time.nowMs(),
    );
    expect(secondPoll.ok).toBe(true);
    if (!secondPoll.ok) {
      throw new Error("expected photos to remain until the dialog closes");
    }
    expect(secondPoll.photos).toHaveLength(2);
  });

  test("rejects a wrong short code, oversized file, and expired session", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(5_000);
    const created = await createPhoneUploadSession(store, time);

    expect(await lookupPhoneUploadShortCode(store, "XXXXXX", time.nowMs())).toEqual({
      ok: false,
      error: "找不到這個短碼，請再確認一次。",
      status: 404,
    });

    expect(
      await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/jpeg",
        bytes: new Uint8Array(10 * 1024 * 1024 + 1),
      }),
    ).toEqual({
      ok: false,
      error: PHONE_UPLOAD_TOO_LARGE_MESSAGE,
      status: 400,
    });

    await expirePhoneUploadSessionForTest(store, created.token, time.nowMs());
    expect(
      await lookupPhoneUploadShortCode(store, created.shortCode, time.nowMs()),
    ).toMatchObject({ ok: false, status: 410 });
    expect(
      await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/png",
        bytes: Uint8Array.from([1]),
      }),
    ).toMatchObject({ ok: false, status: 410 });
  });

  test("expires a session after 10 minutes and deletes photos after close", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(9_000);
    const created = await createPhoneUploadSession(store, time);
    time.advance(SESSION_TTL_MS);
    expect(
      await pollPhoneUploadPhotos(store, created.token, time.nowMs()),
    ).toMatchObject({ ok: false, status: 410 });

    const next = await createPhoneUploadSession(store, time);
    await submitPhoneUploadPhoto(store, time, next.token, {
      mimeType: "image/webp",
      bytes: Uint8Array.from([9]),
    });
    await closePhoneUploadSession(store, next.token);
    const token = parseSessionToken(next.token);
    if (!token) {
      throw new Error("expected a session token");
    }
    expect(await store.listPhotos(token)).toHaveLength(0);
  });
});
