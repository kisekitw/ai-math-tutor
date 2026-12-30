import { describe, expect, test } from "vitest";
import {
  IMAGE_MIME_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  MAX_IMAGE_BYTES,
  parseGuideRequest,
  parseImportProblemRequest,
  parseSocraticGuidance,
} from "./schema";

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
});

describe("parseGuideRequest", () => {
  test("rejects invalid tutor settings", () => {
    const imageDataUrl = pngDataUrl(32);
    const result = parseGuideRequest({
      problem: {
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "加法",
      },
      turns: [],
      studentText: "我先加看看",
      settings: { grade: "G9", guidanceMode: "standard", persona: "warmSenior" },
    });
    expect(result).toEqual({ ok: false, error: "AI 設定格式不正確。" });
  });

  test("requires student text or a canvas snapshot", () => {
    const imageDataUrl = pngDataUrl(32);
    const result = parseGuideRequest({
      problem: {
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "加法",
      },
      turns: [],
      studentText: "   ",
    });
    expect(result.ok).toBe(false);
  });
});

test("Socratic guidance accepts an empty nextMicroStep", () => {
  expect(
    parseSocraticGuidance({
      observation: "看到你的算式了。",
      hintQuestion: "你打算先動哪一個？",
      nextMicroStep: "",
      isSolved: false,
    }),
  ).toEqual({
    ok: true,
    value: {
      observation: "看到你的算式了。",
      hintQuestion: "你打算先動哪一個？",
      nextMicroStep: "",
      isSolved: false,
      suggestedOutcome: undefined,
    },
  });
});
