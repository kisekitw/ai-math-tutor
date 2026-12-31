import { beforeEach, describe, expect, test } from "vitest";
import {
  PHOTO_TTL_MS,
  SESSION_TTL_MS,
  parseSessionToken,
  parseShortCode,
} from "../domain/session";
import {
  PHONE_UPLOAD_MIME_MESSAGE,
  PHONE_UPLOAD_TOO_LARGE_MESSAGE,
} from "../domain/upload";
import {
  createMemoryPhotoRelayStore,
  readMemoryPhotoRelayOpCounts,
  resetMemoryPhotoRelayOpCounts,
  resetMemoryPhotoRelayStore,
} from "../infrastructure/memory-photo-relay-store";
import {
  closePhoneUploadSession,
  createPhoneUploadSession,
  expirePhoneUploadSessionForTest,
  fetchPhoneUploadPhotos,
  lookupPhoneUploadShortCode,
  readPhoneUploadPhoto,
  submitPhoneUploadPhoto,
} from "./relay";

const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const JPEG_BYTES = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
const WEBP_BYTES = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 9,
]);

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
      bytes: PNG_BYTES,
      sequence: 1,
    });
    time.advance(1);
    const second = await submitPhoneUploadPhoto(store, time, created.token, {
      mimeType: "image/jpeg",
      bytes: JPEG_BYTES,
      sequence: 2,
    });
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });

    const fetched = await fetchPhoneUploadPhotos(
      store,
      created.token,
      time.nowMs(),
    );
    expect(fetched.ok).toBe(true);
    if (!fetched.ok) {
      throw new Error("expected photos");
    }
    expect(fetched.photos).toHaveLength(2);
    expect(fetched.photos[0]?.mimeType).toBe("image/png");
    expect(fetched.photos[1]?.mimeType).toBe("image/jpeg");
    expect(JSON.stringify(fetched)).not.toContain("blob.vercel-storage.com");
    expect(JSON.stringify(fetched)).not.toContain("imageDataUrl");

    const firstPhoto = await readPhoneUploadPhoto(
      store,
      created.token,
      fetched.photos[0]?.id,
      time.nowMs(),
    );
    expect(firstPhoto.ok).toBe(true);
    if (!firstPhoto.ok) {
      throw new Error("expected photo bytes");
    }
    expect(firstPhoto.photo.imageDataUrl.startsWith("data:image/png;base64,")).toBe(
      true,
    );
    expect(firstPhoto.photo.imageDataUrl).not.toContain("blob.vercel-storage.com");
  });

  test("rejects a wrong short code, oversized file, spoofed image, and expired session", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(5_000);
    const created = await createPhoneUploadSession(store, time);

    expect(await lookupPhoneUploadShortCode(store, "XXXXXX", time.nowMs())).toEqual({
      ok: false,
      error: "找不到這個短碼，請再確認一次。",
      status: 404,
    });
    const other = await createPhoneUploadSession(store, time);
    const lookedUp = await lookupPhoneUploadShortCode(
      store,
      created.shortCode,
      time.nowMs(),
    );
    expect(lookedUp).toMatchObject({ ok: true, token: created.token });
    expect(lookedUp).not.toMatchObject({ token: other.token });
    expect(
      await fetchPhoneUploadPhotos(store, "XXXXXX", time.nowMs(), true),
    ).toMatchObject({ ok: false, status: 404 });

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

    expect(
      await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/jpeg",
        bytes: PNG_BYTES,
      }),
    ).toEqual({
      ok: false,
      error: PHONE_UPLOAD_MIME_MESSAGE,
      status: 400,
    });

    await expirePhoneUploadSessionForTest(store, created.token, time.nowMs());
    expect(
      await lookupPhoneUploadShortCode(store, created.shortCode, time.nowMs()),
    ).toMatchObject({ ok: false, status: 410 });
    expect(
      await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/png",
        bytes: PNG_BYTES,
      }),
    ).toMatchObject({ ok: false, status: 410 });
  });

  test("rejects a path-traversal photo id", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(7_000);
    const created = await createPhoneUploadSession(store, time);
    expect(
      await readPhoneUploadPhoto(
        store,
        created.token,
        "../sessions/secret",
        time.nowMs(),
      ),
    ).toMatchObject({ ok: false, status: 404 });
  });

  test("blocks new uploads after 10 minutes but still fetches photos for an hour", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(9_000);
    const created = await createPhoneUploadSession(store, time);
    await submitPhoneUploadPhoto(store, time, created.token, {
      mimeType: "image/webp",
      bytes: WEBP_BYTES,
      sequence: 1,
    });
    time.advance(SESSION_TTL_MS);
    expect(
      await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/png",
        bytes: PNG_BYTES,
      }),
    ).toMatchObject({ ok: false, status: 410 });
    const fetched = await fetchPhoneUploadPhotos(
      store,
      created.token,
      time.nowMs(),
    );
    expect(fetched.ok).toBe(true);
    if (!fetched.ok) {
      throw new Error("expected photos after QR expiry");
    }
    expect(fetched.photos).toHaveLength(1);

    await closePhoneUploadSession(store, created.token);
    const token = parseSessionToken(created.token);
    if (!token) {
      throw new Error("expected a session token");
    }
    expect(await store.listPhotos(token)).toHaveLength(0);

    const next = await createPhoneUploadSession(store, time);
    await submitPhoneUploadPhoto(store, time, next.token, {
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    time.advance(PHOTO_TTL_MS);
    expect(
      await fetchPhoneUploadPhotos(store, next.token, time.nowMs(), true),
    ).toMatchObject({ ok: false, status: 410 });
    await store.cleanupExpired(time.nowMs());
    const nextToken = parseSessionToken(next.token);
    if (!nextToken) {
      throw new Error("expected a session token");
    }
    expect(await store.listPhotos(nextToken)).toHaveLength(0);
    expect(await store.getSession(nextToken)).toBeNull();
    const nextShortCode = parseShortCode(next.shortCode);
    if (!nextShortCode) {
      throw new Error("expected a short code");
    }
    expect(await store.getSessionByShortCode(nextShortCode)).toBeNull();
  });

  test("counts blob-equivalent ops for one session, 10 photos, 2 refreshes, and close", async () => {
    const store = createMemoryPhotoRelayStore();
    const time = clock(20_000);
    resetMemoryPhotoRelayOpCounts();
    const created = await createPhoneUploadSession(store, time);
    for (let index = 1; index <= 10; index += 1) {
      time.advance(1);
      const submitted = await submitPhoneUploadPhoto(store, time, created.token, {
        mimeType: "image/png",
        bytes: PNG_BYTES,
        sequence: index,
      });
      expect(submitted).toEqual({ ok: true });
    }

    const firstRefresh = await fetchPhoneUploadPhotos(
      store,
      created.token,
      time.nowMs(),
      true,
    );
    expect(firstRefresh.ok).toBe(true);
    if (!firstRefresh.ok) {
      throw new Error("expected photos");
    }
    expect(firstRefresh.photos).toHaveLength(10);
    expect(
      firstRefresh.photos.every(
        (photo) => "imageDataUrl" in photo && photo.imageDataUrl.length > 0,
      ),
    ).toBe(true);

    const knownIds = firstRefresh.photos.map((photo) => photo.id).join(",");
    const getsAfterFirstRefresh = readMemoryPhotoRelayOpCounts().get;
    const secondRefresh = await fetchPhoneUploadPhotos(
      store,
      created.token,
      time.nowMs(),
      true,
      knownIds,
    );
    expect(secondRefresh.ok).toBe(true);
    if (!secondRefresh.ok) {
      throw new Error("expected photos");
    }
    expect(secondRefresh.photos).toHaveLength(10);
    expect(
      secondRefresh.photos.every((photo) => !("imageDataUrl" in photo)),
    ).toBe(true);
    expect(readMemoryPhotoRelayOpCounts().get).toBe(getsAfterFirstRefresh + 1);

    await closePhoneUploadSession(store, created.token);
    const ops = readMemoryPhotoRelayOpCounts();
    const advanced = ops.put + ops.list;
    const simple = ops.get;
    expect(advanced).toBeLessThanOrEqual(17);
    expect(simple).toBeLessThanOrEqual(24);
    expect(ops.del).toBeGreaterThanOrEqual(10);
    console.log(
      JSON.stringify({
        journey: "1 session, 10 photos, 2 refreshes with bytes, close",
        ops,
        advanced,
        simple,
      }),
    );
  });
});
