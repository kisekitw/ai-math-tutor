import { describe, expect, test } from "vitest";
import { parseSplitProblemsRequest, parseSplitProblemsResponse } from "./split-schema";

const photo = {
  id: "p1",
  mimeType: "image/png" as const,
  imageDataUrl:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
};

describe("split schema", () => {
  test("parses a batch of photos", () => {
    const parsed = parseSplitProblemsRequest({ photos: [photo] });
    expect(parsed.ok).toBe(true);
  });

  test("rejects an empty batch", () => {
    expect(parseSplitProblemsRequest({ photos: [] }).ok).toBe(false);
  });

  test("parses split problems that reference known photos", () => {
    const parsed = parseSplitProblemsResponse(
      {
        problems: [
          {
            id: "q35",
            questionNumber: 35,
            extractedText: "35",
            completeness: "complete",
            regions: [
              {
                photoId: "p1",
                rect: { x: 0, y: 0, width: 1, height: 1 },
              },
            ],
          },
        ],
      },
      [
        {
          ...photo,
          uploadIndex: 0,
          pageNumber: 4,
        },
      ],
    );
    expect(parsed.ok).toBe(true);
  });
});
