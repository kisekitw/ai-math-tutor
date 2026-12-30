import { describe, expect, test } from "vitest";
import { parseSocraticGuidance } from "@/features/shared/domain";
import { parseAvailableModelsResponse, parseGuideRequest } from "./schema";

function pngDataUrl(byteLength: number): string {
  const bytes = Buffer.alloc(byteLength, 1);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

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

  test("accepts a canvas snapshot when the student sends no text", () => {
    const imageDataUrl = pngDataUrl(32);
    const result = parseGuideRequest({
      problem: {
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "加法",
      },
      turns: [
        {
          id: "s1",
          role: "student",
          text: "我先加看看",
          createdAt: "2026-12-30T00:00:00.000Z",
        },
      ],
      studentText: "   ",
      canvasSnapshotDataUrl: imageDataUrl,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected canvas-only guide request to parse");
    }
    expect(result.value.studentText).toBe("");
    expect(result.value.turns).toHaveLength(1);
    expect(result.value.canvasSnapshotDataUrl).toBe(imageDataUrl);
  });

  test("rejects a broken problem, turn list, or canvas", () => {
    expect(parseGuideRequest(null).ok).toBe(false);
    expect(
      parseGuideRequest({
        problem: { extractedText: "1+1=?" },
        turns: [],
        studentText: "hi",
      }).ok,
    ).toBe(false);
    expect(
      parseGuideRequest({
        problem: {
          imageDataUrl: pngDataUrl(32),
          mimeType: "image/png",
          extractedText: "1+1=?",
          topic: "加法",
        },
        turns: "nope",
        studentText: "hi",
      }).ok,
    ).toBe(false);
    expect(
      parseGuideRequest({
        problem: {
          imageDataUrl: pngDataUrl(32),
          mimeType: "image/png",
          extractedText: "1+1=?",
          topic: "加法",
        },
        turns: [{ id: "bad" }],
        studentText: "hi",
      }).ok,
    ).toBe(false);
    expect(
      parseGuideRequest({
        problem: {
          imageDataUrl: pngDataUrl(32),
          mimeType: "image/png",
          extractedText: "1+1=?",
          topic: "加法",
        },
        turns: [],
        studentText: 3,
      }).ok,
    ).toBe(false);
    expect(
      parseGuideRequest({
        problem: {
          imageDataUrl: pngDataUrl(32),
          mimeType: "image/png",
          extractedText: "1+1=?",
          topic: "加法",
        },
        turns: [],
        studentText: "hi",
        canvasSnapshotDataUrl: "bad",
      }).ok,
    ).toBe(false);
  });
});

describe("parseAvailableModelsResponse", () => {
  test("accepts a trimmed model list", () => {
    expect(
      parseAvailableModelsResponse({
        models: [
          {
            id: " mock-gemini ",
            provider: "mock",
            label: " Gemini 3.5 Flash-Lite ",
          },
        ],
        defaultModelId: "mock-gemini",
      }),
    ).toEqual({
      ok: true,
      value: {
        models: [
          {
            id: "mock-gemini",
            provider: "mock",
            label: "Gemini 3.5 Flash-Lite",
          },
        ],
        defaultModelId: "mock-gemini",
      },
    });
  });

  test("rejects a malformed model list", () => {
    expect(parseAvailableModelsResponse(null).ok).toBe(false);
    expect(
      parseAvailableModelsResponse({ models: [], defaultModelId: 3 }).ok,
    ).toBe(false);
    expect(
      parseAvailableModelsResponse({
        models: [{ id: "", provider: "mock", label: "Gemini" }],
        defaultModelId: "mock-gemini",
      }).ok,
    ).toBe(false);
    expect(
      parseAvailableModelsResponse({
        models: [{ id: "x", provider: "other", label: "X" }],
        defaultModelId: "x",
      }).ok,
    ).toBe(false);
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
