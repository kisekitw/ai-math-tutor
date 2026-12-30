import { describe, expect, test } from "vitest";
import {
  IMAGE_MIME_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  MAX_IMAGE_BYTES,
} from "@/features/shared/domain";
import { parseImportProblemRequest, parseImportedProblem } from "./schema";

function pngDataUrl(byteLength: number): string {
  const bytes = Buffer.alloc(byteLength, 1);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

describe("parseImportProblemRequest", () => {
  test("accepts a small PNG data URL", () => {
    const imageDataUrl = pngDataUrl(32);
    expect(
      parseImportProblemRequest({
        imageDataUrl,
        mimeType: "image/png",
      }),
    ).toEqual({
      ok: true,
      value: {
        imageDataUrl,
        mimeType: "image/png",
        settings: {
          grade: "G6",
          guidanceMode: "standard",
          persona: "warmSenior",
        },
      },
    });
  });

  test("rejects images larger than 5MB", () => {
    const result = parseImportProblemRequest({
      imageDataUrl: pngDataUrl(MAX_IMAGE_BYTES + 1),
      mimeType: "image/png",
    });
    expect(result).toEqual({ ok: false, error: IMAGE_TOO_LARGE_MESSAGE });
  });

  test("rejects a disallowed MIME type", () => {
    const result = parseImportProblemRequest({
      imageDataUrl: "data:image/gif;base64,aaaa",
      mimeType: "image/gif",
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected rejection");
    }
    expect(result.error).toBe(IMAGE_MIME_MESSAGE);
  });

  test("rejects a missing body and invalid settings", () => {
    expect(parseImportProblemRequest(null)).toEqual({
      ok: false,
      error: "請上傳數學題圖片。",
    });
    expect(
      parseImportProblemRequest({
        imageDataUrl: pngDataUrl(32),
        mimeType: "image/png",
        settings: { grade: "G9" },
      }),
    ).toEqual({ ok: false, error: "AI 設定格式不正確。" });
  });
});

describe("parseImportedProblem", () => {
  const image = {
    imageDataUrl: pngDataUrl(32),
    mimeType: "image/png" as const,
  };

  test("trims extracted text and topic", () => {
    expect(
      parseImportedProblem(
        { extractedText: "  1+1=?  ", topic: "  加法  " },
        image,
      ),
    ).toEqual({
      ok: true,
      value: {
        imageDataUrl: image.imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "加法",
      },
    });
  });

  test("rejects a blank model payload", () => {
    expect(parseImportedProblem(null, image).ok).toBe(false);
    expect(
      parseImportedProblem({ extractedText: "  ", topic: "加法" }, image).ok,
    ).toBe(false);
    expect(
      parseImportedProblem({ extractedText: "1+1=?", topic: "  " }, image).ok,
    ).toBe(false);
  });
});
