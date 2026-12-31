import { beforeEach, describe, expect, test, vi } from "vitest";
import { buildPhotoId } from "../domain/session";

type BlobRecord = {
  pathname: string;
  body: string | Uint8Array;
  contentType: string;
};

const blobs = new Map<string, BlobRecord>();
const listCalls: string[] = [];
const putOptions: Array<{ ttlDays?: number }> = [];

vi.mock("@vercel/blob", () => ({
  async put(
    pathname: string,
    body: string | Buffer,
    options: { contentType?: string; ttlDays?: number },
  ) {
    putOptions.push(options);
    blobs.set(pathname, {
      pathname,
      body: typeof body === "string" ? body : new Uint8Array(body),
      contentType: options.contentType ?? "application/octet-stream",
    });
    return { pathname, url: `https://private.example/${pathname}` };
  },
  async get(pathname: string) {
    const record = blobs.get(pathname);
    if (!record) {
      return null;
    }
    const bytes =
      typeof record.body === "string"
        ? new TextEncoder().encode(record.body)
        : record.body;
    return {
      statusCode: 200,
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      }),
      blob: { pathname, url: `https://private.example/${pathname}` },
    };
  },
  async list(options: { prefix?: string }) {
    listCalls.push(options.prefix ?? "");
    return {
      blobs: [...blobs.values()]
        .filter((blob) => blob.pathname.startsWith(options.prefix ?? ""))
        .map((blob) => ({ pathname: blob.pathname })),
      hasMore: false,
    };
  },
  async del(pathname: string | string[]) {
    for (const key of Array.isArray(pathname) ? pathname : [pathname]) {
      blobs.delete(key);
    }
  },
}));

const { createBlobPhotoRelayStore } = await import("./blob-photo-relay-store");

const token = "a".repeat(64) as `${string}`;
const shortCode = "ABC234" as `${string}`;
const photoId = buildPhotoId(1_100, 1, "a1b2c3d4e5f60718");

describe("blob photo relay store", () => {
  beforeEach(() => {
    blobs.clear();
    listCalls.length = 0;
    putOptions.length = 0;
  });

  test("lists photos by session prefix and never sets ttlDays", async () => {
    const store = createBlobPhotoRelayStore();
    await store.createSession({
      token: token as never,
      shortCode: shortCode as never,
      createdAtMs: 1_000,
      expiresAtMs: 2_000,
      closed: false,
    });
    await store.addPhoto(token as never, {
      id: photoId,
      mimeType: "image/jpeg",
      bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]),
      uploadedAtMs: 1_100,
    });

    expect(putOptions.every((options) => options.ttlDays === undefined)).toBe(
      true,
    );
    expect(
      [...blobs.keys()].some((pathname) => pathname.includes('"photos"')),
    ).toBe(false);
    const sessionJson = [...blobs.values()].find((blob) =>
      blob.pathname.includes("/sessions/"),
    );
    expect(String(sessionJson?.body)).not.toContain("photos");

    listCalls.length = 0;
    const metas = await store.listPhotos(token as never);
    expect(metas).toHaveLength(1);
    expect(metas[0]?.id).toBe(photoId);
    expect(listCalls).toEqual([`phone-upload/photos/${token}/`]);

    const photo = await store.getPhoto(token as never, photoId);
    expect(photo?.bytes[0]).toBe(0xff);
  });

  test("deletes stored photos on cleanup and close paths", async () => {
    const store = createBlobPhotoRelayStore();
    await store.createSession({
      token: token as never,
      shortCode: shortCode as never,
      createdAtMs: 1_000,
      expiresAtMs: 2_000,
      closed: false,
    });
    await store.addPhoto(token as never, {
      id: photoId,
      mimeType: "image/png",
      bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      uploadedAtMs: 1_100,
    });

    await store.cleanupExpired(1_100 + 60 * 60 * 1000);
    expect(await store.getPhoto(token as never, photoId)).toBeNull();
    expect(
      [...blobs.keys()].some((pathname) => pathname.includes(photoId)),
    ).toBe(false);
  });

  test("sweeps sessions older than one hour and leftover photos for those sessions", async () => {
    const store = createBlobPhotoRelayStore();
    await store.createSession({
      token: token as never,
      shortCode: shortCode as never,
      createdAtMs: 1_000,
      expiresAtMs: 2_000,
      closed: false,
    });
    await store.addPhoto(token as never, {
      id: photoId,
      mimeType: "image/jpeg",
      bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]),
      uploadedAtMs: 1_100,
    });

    await store.cleanupExpired(1_000 + 60 * 60 * 1000);
    expect(await store.getSession(token as never)).toBeNull();
    expect(await store.getSessionByShortCode(shortCode as never)).toBeNull();
    expect(
      [...blobs.keys()].some((pathname) => pathname.includes(photoId)),
    ).toBe(false);
  });
});
