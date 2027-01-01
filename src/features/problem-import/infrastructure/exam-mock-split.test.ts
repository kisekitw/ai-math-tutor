import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { mockSplitExamBatch } from "./exam-mock-split";
import type { BatchPhoto } from "../domain/split";

function jpegPhoto(
  id: string,
  fileName: string,
  uploadIndex: number,
): BatchPhoto {
  const bytes = readFileSync(
    path.join(process.cwd(), "e2e/fixtures", fileName),
  );
  return {
    id,
    mimeType: "image/jpeg",
    imageDataUrl: `data:image/jpeg;base64,${bytes.toString("base64")}`,
    uploadIndex,
    pageNumber: null,
  };
}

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

describe("mockSplitExamBatch", () => {
  test("joins Q35 across real page 4 and page 5", () => {
    const problems = mockSplitExamBatch([
      jpegPhoto("p5", "exam-page5.jpg", 0),
      jpegPhoto("p4", "exam-page4.jpg", 1),
    ]);
    const q35 = problems?.find((problem) => problem.questionNumber === 35);
    expect(q35?.regions).toHaveLength(2);
    expect(q35?.regions[0]?.photoId).toBe("p4");
    expect(q35?.regions[1]?.photoId).toBe("p5");
    expect(q35?.completeness).toBe("complete");
    expect(q35?.extractedText).toContain(
      "35. 如下圖，鋪色部分的周長大約是多少公分？",
    );
  });

  test("marks Q35 incomplete when real page 5 is missing", () => {
    const problems = mockSplitExamBatch([
      jpegPhoto("p4", "exam-page4.jpg", 0),
    ]);
    const q35 = problems?.find((problem) => problem.questionNumber === 35);
    expect(q35?.completeness).toBe("missing-continuation");
    expect(q35?.regions).toHaveLength(1);
  });

  test("joins Q38 across columns on real page 5", () => {
    const problems = mockSplitExamBatch([
      jpegPhoto("p5", "exam-page5.jpg", 0),
    ]);
    const q38 = problems?.find((problem) => problem.questionNumber === 38);
    expect(q38?.regions).toHaveLength(2);
    expect(q38?.extractedText).toContain("相差多少平方公分？");
  });

  test("recognizes phone-compressed real page sizes", () => {
    const problems = mockSplitExamBatch([
      {
        id: "p4",
        mimeType: "image/png",
        imageDataUrl: pngWithSize(1493, 2048),
        uploadIndex: 0,
        pageNumber: null,
      },
      {
        id: "p5",
        mimeType: "image/png",
        imageDataUrl: pngWithSize(1450, 2048),
        uploadIndex: 1,
        pageNumber: null,
      },
    ]);
    expect(problems?.map((problem) => problem.questionNumber)).toEqual([
      34, 35, 38, 39,
    ]);
  });

  test("returns null for ordinary photos", () => {
    expect(
      mockSplitExamBatch([
        {
          id: "other",
          mimeType: "image/png",
          imageDataUrl: pngWithSize(640, 900),
          uploadIndex: 0,
          pageNumber: null,
        },
      ]),
    ).toBeNull();
  });
});
