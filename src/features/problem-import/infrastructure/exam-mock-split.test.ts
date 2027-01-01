import { describe, expect, test } from "vitest";
import { mockSplitExamBatch } from "./exam-mock-split";
import type { BatchPhoto } from "../domain/split";

function pngWithSize(width: number, height: number): string {
  const bytes = Buffer.alloc(24, 0);
  bytes[0] = 0x89;
  bytes[1] = 0x50;
  bytes[2] = 0x4e;
  bytes[3] = 0x47;
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

function photo(id: string, width: number, uploadIndex: number): BatchPhoto {
  return {
    id,
    mimeType: "image/png",
    imageDataUrl: pngWithSize(width, 1000),
    uploadIndex,
    pageNumber: null,
  };
}

describe("mockSplitExamBatch", () => {
  test("joins Q35 across page 4 and page 5", () => {
    const problems = mockSplitExamBatch([
      photo("p5", 820, 0),
      photo("p4", 800, 1),
    ]);
    const q35 = problems?.find((problem) => problem.questionNumber === 35);
    expect(q35?.regions).toHaveLength(2);
    expect(q35?.completeness).toBe("complete");
  });

  test("marks Q35 incomplete when page 5 is missing", () => {
    const problems = mockSplitExamBatch([photo("p4", 800, 0)]);
    const q35 = problems?.find((problem) => problem.questionNumber === 35);
    expect(q35?.completeness).toBe("missing-continuation");
    expect(q35?.regions).toHaveLength(1);
  });

  test("joins Q38 across columns on page 5", () => {
    const problems = mockSplitExamBatch([photo("p5", 820, 0)]);
    const q38 = problems?.find((problem) => problem.questionNumber === 38);
    expect(q38?.regions).toHaveLength(2);
  });

  test("returns null for ordinary photos", () => {
    expect(mockSplitExamBatch([photo("other", 640, 0)])).toBeNull();
  });
});
