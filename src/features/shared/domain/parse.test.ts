import { describe, expect, test } from "vitest";
import {
  GUIDE_PAYLOAD_MESSAGE,
  MODEL_RESPONSE_MESSAGE,
  isProblemOutcome,
  isProblemSourceKind,
  parseProblemAsset,
  parseSocraticGuidance,
  parseTutorTurn,
} from "./parse";

const imageDataUrl = "data:image/png;base64,aaaa";

describe("parseProblemAsset", () => {
  test("trims topic and extracted text", () => {
    expect(
      parseProblemAsset({
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "  1+1=?  ",
        topic: "  加法  ",
      }),
    ).toEqual({
      ok: true,
      value: {
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "加法",
      },
    });
  });

  test("rejects a missing problem object", () => {
    expect(parseProblemAsset(null)).toEqual({
      ok: false,
      error: GUIDE_PAYLOAD_MESSAGE,
    });
  });

  test("rejects blank topic or extracted text", () => {
    expect(
      parseProblemAsset({
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "   ",
        topic: "加法",
      }).ok,
    ).toBe(false);
    expect(
      parseProblemAsset({
        imageDataUrl,
        mimeType: "image/png",
        extractedText: "1+1=?",
        topic: "   ",
      }).ok,
    ).toBe(false);
  });
});

describe("parseSocraticGuidance", () => {
  test("rejects a non-object payload", () => {
    expect(parseSocraticGuidance("nope")).toEqual({
      ok: false,
      error: MODEL_RESPONSE_MESSAGE,
    });
  });

  test("rejects missing observation or hint", () => {
    expect(
      parseSocraticGuidance({
        observation: "   ",
        hintQuestion: "下一步？",
        isSolved: false,
      }).ok,
    ).toBe(false);
  });

  test("rejects a non-string nextMicroStep", () => {
    expect(
      parseSocraticGuidance({
        observation: "看到你的算式了。",
        hintQuestion: "下一步？",
        nextMicroStep: 3,
        isSolved: false,
      }).ok,
    ).toBe(false);
  });

  test("keeps a valid suggested outcome and drops a blank next step", () => {
    expect(
      parseSocraticGuidance({
        observation: "  兩邊先減 3 這步對了。  ",
        hintQuestion: "  接下來呢？  ",
        nextMicroStep: "  先除以 2。  ",
        isSolved: true,
        suggestedOutcome: "correct",
      }),
    ).toEqual({
      ok: true,
      value: {
        observation: "兩邊先減 3 這步對了。",
        hintQuestion: "接下來呢？",
        nextMicroStep: "先除以 2。",
        isSolved: true,
        suggestedOutcome: "correct",
      },
    });
  });

  test("rejects an unknown suggested outcome", () => {
    expect(
      parseSocraticGuidance({
        observation: "看到你的算式了。",
        hintQuestion: "下一步？",
        isSolved: false,
        suggestedOutcome: "done",
      }).ok,
    ).toBe(false);
  });
});

describe("parseTutorTurn", () => {
  test("parses a student turn with canvas and guidance", () => {
    expect(
      parseTutorTurn({
        id: "t1",
        role: "tutor",
        text: "下一步？",
        createdAt: "2026-12-30T00:00:00.000Z",
        canvasSnapshotDataUrl: imageDataUrl,
        guidance: {
          observation: "看到你的算式了。",
          hintQuestion: "下一步？",
          nextMicroStep: "",
          isSolved: false,
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        id: "t1",
        role: "tutor",
        canvasSnapshotDataUrl: imageDataUrl,
      },
    });
  });

  test("rejects an invalid role or canvas", () => {
    expect(
      parseTutorTurn({
        id: "t1",
        role: "parent",
        text: "hi",
        createdAt: "2026-12-30T00:00:00.000Z",
      }).ok,
    ).toBe(false);
    expect(
      parseTutorTurn({
        id: "t1",
        role: "student",
        text: "hi",
        createdAt: "2026-12-30T00:00:00.000Z",
        canvasSnapshotDataUrl: "bad",
      }).ok,
    ).toBe(false);
  });
});

test("outcome and source kind guards accept only known values", () => {
  expect(isProblemOutcome("correct")).toBe(true);
  expect(isProblemOutcome("incorrect")).toBe(true);
  expect(isProblemOutcome("conceptStuck")).toBe(true);
  expect(isProblemOutcome("done")).toBe(false);
  expect(isProblemSourceKind("homework")).toBe(true);
  expect(isProblemSourceKind("exam")).toBe(true);
  expect(isProblemSourceKind("quiz")).toBe(false);
});
