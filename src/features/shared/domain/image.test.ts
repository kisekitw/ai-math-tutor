import { describe, expect, test } from "vitest";
import {
  IMAGE_INVALID_MESSAGE,
  IMAGE_MIME_MESSAGE,
  IMAGE_REQUIRED_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  MAX_IMAGE_BYTES,
  decodedBase64ByteLength,
  isImageMimeType,
  parseImageDataUrl,
} from "./image";

function pngDataUrl(byteLength: number): string {
  const bytes = Buffer.alloc(byteLength, 1);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

describe("isImageMimeType", () => {
  test("accepts png, jpeg, and webp", () => {
    expect(isImageMimeType("image/png")).toBe(true);
    expect(isImageMimeType("image/jpeg")).toBe(true);
    expect(isImageMimeType("image/webp")).toBe(true);
  });

  test("rejects other mime types", () => {
    expect(isImageMimeType("image/gif")).toBe(false);
    expect(isImageMimeType("image/jpg")).toBe(false);
  });
});

describe("decodedBase64ByteLength", () => {
  test("accounts for double padding", () => {
    expect(decodedBase64ByteLength("YQ==")).toBe(1);
  });

  test("accounts for single padding", () => {
    expect(decodedBase64ByteLength("YWI=")).toBe(2);
  });

  test("counts unpadded payloads", () => {
    expect(decodedBase64ByteLength("YWJj")).toBe(3);
  });
});

describe("parseImageDataUrl", () => {
  test("rejects a missing image", () => {
    expect(parseImageDataUrl(undefined)).toEqual({
      ok: false,
      error: IMAGE_REQUIRED_MESSAGE,
    });
    expect(parseImageDataUrl("")).toEqual({
      ok: false,
      error: IMAGE_REQUIRED_MESSAGE,
    });
  });

  test("rejects a non-image data URL", () => {
    expect(parseImageDataUrl("not-an-image")).toEqual({
      ok: false,
      error: IMAGE_INVALID_MESSAGE,
    });
  });

  test("rejects a disallowed image mime in the data URL", () => {
    expect(parseImageDataUrl("data:image/gif;base64,aaaa")).toEqual({
      ok: false,
      error: IMAGE_MIME_MESSAGE,
    });
  });

  test("accepts image/jpg as a jpeg hint", () => {
    const imageDataUrl = "data:image/jpeg;base64,aaaa";
    expect(parseImageDataUrl(imageDataUrl, "image/jpg")).toEqual({
      ok: true,
      value: {
        imageDataUrl,
        mimeType: "image/jpeg",
        byteLength: 3,
      },
    });
  });

  test("rejects a hint that does not match the data URL", () => {
    expect(
      parseImageDataUrl("data:image/png;base64,aaaa", "image/jpeg"),
    ).toEqual({
      ok: false,
      error: IMAGE_MIME_MESSAGE,
    });
  });

  test("rejects a hint that is not a supported mime type", () => {
    expect(
      parseImageDataUrl("data:image/png;base64,aaaa", "image/gif"),
    ).toEqual({
      ok: false,
      error: IMAGE_MIME_MESSAGE,
    });
  });

  test("rejects images larger than 5MB", () => {
    expect(parseImageDataUrl(pngDataUrl(MAX_IMAGE_BYTES + 1))).toEqual({
      ok: false,
      error: IMAGE_TOO_LARGE_MESSAGE,
    });
  });

  test("accepts an image at the 5MB limit", () => {
    const imageDataUrl = pngDataUrl(MAX_IMAGE_BYTES);
    const parsed = parseImageDataUrl(imageDataUrl, "image/png");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      throw new Error("expected the 5MB image to parse");
    }
    expect(parsed.value.byteLength).toBe(MAX_IMAGE_BYTES);
  });
});
