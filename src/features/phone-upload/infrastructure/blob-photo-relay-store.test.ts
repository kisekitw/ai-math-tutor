import { beforeEach, describe, expect, test, vi } from "vitest";

type BlobRecord = {
  pathname: string;
  body: string | Uint8Array;
  contentType: string;
};

const blobs = new Map<string, BlobRecord>();
const listCalls: string[] = [];

vi.mock("@vercel/blob", () => ({
  async put(
    pathname: string,
    body: string | Buffer,
    options: { contentType?: string },
  ) {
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

describe("blob photo relay store", () => {
  beforeEach(() => {
    blobs.clear();
    listCalls.length = 0;
  });

  test("polls photo metadata without listing blobs", async () => {
    const store = createBlobPhotoRelayStore();
    await store.createSession({
      token: token as never,
      shortCode: shortCode as never,
      createdAtMs: 1_000,
      expiresAtMs: 2_000,
      closed: false,
      photoCount: 0,
    });
    await store.addPhoto(token as never, {
      id: "a1b2c3d4e5f60718",
      mimeType: "image/jpeg",
      bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]),
      uploadedAtMs: 1_100,
      sequence: 1,
    });

    listCalls.length = 0;
    const metas = await store.listPhotoMetas(token as never);
    expect(metas).toHaveLength(1);
    expect(metas[0]?.id).toBe("a1b2c3d4e5f60718");
    expect(listCalls).toEqual([]);

    const photo = await store.getPhoto(token as never, "a1b2c3d4e5f60718");
    expect(photo?.bytes[0]).toBe(0xff);
    expect(listCalls).toEqual([]);
  });

  test("deletes stored photos on cleanup and close paths", async () => {
    const store = createBlobPhotoRelayStore();
    await store.createSession({
      token: token as never,
      shortCode: shortCode as never,
      createdAtMs: 1_000,
      expiresAtMs: 2_000,
      closed: false,
      photoCount: 1,
    });
    await store.addPhoto(token as never, {
      id: "a1b2c3d4e5f60718",
      mimeType: "image/png",
      bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      uploadedAtMs: 1_000,
      sequence: 1,
    });

    await store.cleanupExpired(1_000 + 60 * 60 * 1000);
    expect(await store.getPhoto(token as never, "a1b2c3d4e5f60718")).toBeNull();
    expect(
      [...blobs.keys()].some((pathname) => pathname.includes("a1b2c3d4e5f60718")),
    ).toBe(false);
  });
});
