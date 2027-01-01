import { describe, expect, test } from "vitest";
import {
  IMAGE_MIME_MESSAGE,
  IMAGE_REQUIRED_MESSAGE,
  MODEL_RESPONSE_MESSAGE,
} from "@/features/shared/domain";
import {
  parseSplitProblemsRequest,
  parseSplitProblemsResponse,
} from "./split-schema";
import type { BatchPhoto } from "./split";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const photo = {
  id: "p1",
  mimeType: "image/png" as const,
  imageDataUrl: png,
};

const batchPhoto: BatchPhoto = {
  ...photo,
  uploadIndex: 0,
  pageNumber: 4,
};

describe("parseSplitProblemsRequest", () => {
  test("parses a batch of photos and keeps page numbers", () => {
    expect(
      parseSplitProblemsRequest({
        photos: [{ ...photo, id: " p1 ", pageNumber: 4, uploadIndex: 2 }],
      }),
    ).toEqual({
      ok: true,
      value: {
        photos: [
          {
            id: "p1",
            mimeType: "image/png",
            imageDataUrl: png,
            uploadIndex: 2,
            pageNumber: 4,
          },
        ],
      },
    });
  });

  test("defaults upload index and page number", () => {
    const parsed = parseSplitProblemsRequest({ photos: [photo] });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.photos[0]?.uploadIndex).toBe(0);
    expect(parsed.value.photos[0]?.pageNumber).toBeNull();
  });

  test("rejects an empty or missing batch", () => {
    expect(parseSplitProblemsRequest(null)).toEqual({
      ok: false,
      error: IMAGE_REQUIRED_MESSAGE,
    });
    expect(parseSplitProblemsRequest({ photos: [] }).ok).toBe(false);
    expect(parseSplitProblemsRequest({ photos: "nope" }).ok).toBe(false);
  });

  test("rejects a photo without an id or with a bad image", () => {
    expect(
      parseSplitProblemsRequest({ photos: [{ ...photo, id: "  " }] }),
    ).toEqual({ ok: false, error: IMAGE_REQUIRED_MESSAGE });
    expect(
      parseSplitProblemsRequest({
        photos: [{ ...photo, mimeType: "image/gif" }],
      }),
    ).toEqual({ ok: false, error: IMAGE_MIME_MESSAGE });
  });
});

describe("parseSplitProblemsResponse", () => {
  test("parses split problems that reference known photos", () => {
    const parsed = parseSplitProblemsResponse(
      {
        problems: [
          {
            id: " q35 ",
            questionNumber: 35,
            extractedText: " 35題 ",
            completeness: "missing-continuation",
            regions: [
              {
                photoId: "p1",
                rect: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
              },
            ],
          },
        ],
      },
      [batchPhoto],
    );
    expect(parsed).toEqual({
      ok: true,
      value: [
        {
          id: "q35",
          questionNumber: 35,
          extractedText: "35題",
          completeness: "missing-continuation",
          regions: [
            {
              photoId: "p1",
              rect: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
            },
          ],
        },
      ],
    });
  });

  test("sorts parsed problems by question number", () => {
    const parsed = parseSplitProblemsResponse(
      {
        problems: [
          {
            id: "q39",
            questionNumber: 39,
            regions: [
              { photoId: "p1", rect: { x: 0, y: 0, width: 1, height: 1 } },
            ],
          },
          {
            id: "q35",
            questionNumber: 35,
            regions: [
              { photoId: "p1", rect: { x: 0, y: 0, width: 1, height: 1 } },
            ],
          },
        ],
      },
      [batchPhoto],
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.map((problem) => problem.id)).toEqual(["q35", "q39"]);
  });

  test("fills defaults for missing id, number, text, and completeness", () => {
    const parsed = parseSplitProblemsResponse(
      {
        problems: [
          {
            regions: [
              { photoId: "p1", rect: { x: 0, y: 0, width: 1, height: 1 } },
            ],
          },
        ],
      },
      [batchPhoto],
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value[0]).toMatchObject({
      id: "problem-1",
      questionNumber: null,
      extractedText: "",
      completeness: "complete",
    });
  });

  test("rejects malformed model output", () => {
    expect(parseSplitProblemsResponse(null, [batchPhoto])).toEqual({
      ok: false,
      error: MODEL_RESPONSE_MESSAGE,
    });
    expect(parseSplitProblemsResponse({ problems: [] }, [batchPhoto]).ok).toBe(
      false,
    );
    expect(
      parseSplitProblemsResponse({ problems: [{ regions: [] }] }, [batchPhoto])
        .ok,
    ).toBe(false);
    expect(
      parseSplitProblemsResponse(
        {
          problems: [
            {
              regions: [
                {
                  photoId: "missing",
                  rect: { x: 0, y: 0, width: 1, height: 1 },
                },
              ],
            },
          ],
        },
        [batchPhoto],
      ).ok,
    ).toBe(false);
    expect(
      parseSplitProblemsResponse(
        {
          problems: [
            {
              regions: [{ photoId: "p1", rect: { x: 0, y: 0, width: 1 } }],
            },
          ],
        },
        [batchPhoto],
      ).ok,
    ).toBe(false);
    expect(
      parseSplitProblemsResponse(
        { problems: [{ regions: [{ photoId: 1, rect: {} }] }] },
        [batchPhoto],
      ).ok,
    ).toBe(false);
  });
});
