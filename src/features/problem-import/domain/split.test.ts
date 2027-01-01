import { describe, expect, test } from "vitest";
import { FULL_CROP_RECT } from "./crop";
import {
  appendMissingRegions,
  canStartSplitProblem,
  fallbackSplitFromPhotos,
  findStartedProblem,
  isCompleteSplitProblem,
  mergeProblemWithPrevious,
  orderPhotosForReading,
  sortProblemsByQuestionNumber,
  splitProblemAt,
  wholeBatchPhotos,
  type BatchPhoto,
  type SplitProblem,
} from "./split";

function photo(
  id: string,
  uploadIndex: number,
  pageNumber: number | null,
): BatchPhoto {
  return {
    id,
    mimeType: "image/png",
    imageDataUrl: "data:image/png;base64,aaa",
    uploadIndex,
    pageNumber,
  };
}

function problem(
  id: string,
  questionNumber: number | null,
  regionCount = 1,
  completeness: SplitProblem["completeness"] = "complete",
  extractedText = id,
): SplitProblem {
  return {
    id,
    questionNumber,
    regions: Array.from({ length: regionCount }, (_, index) => ({
      photoId: `${id}-${index}`,
      rect: { ...FULL_CROP_RECT, x: index / 10 },
    })),
    completeness,
    extractedText,
  };
}

describe("split domain", () => {
  test("orders photos by printed page number before upload order", () => {
    expect(
      orderPhotosForReading([photo("p5", 0, 5), photo("p4", 1, 4)]).map(
        (item) => item.id,
      ),
    ).toEqual(["p4", "p5"]);
  });

  test("keeps upload order when page numbers are missing", () => {
    expect(
      orderPhotosForReading([photo("b", 1, null), photo("a", 0, null)]).map(
        (item) => item.id,
      ),
    ).toEqual(["a", "b"]);
  });

  test("sorts split problems by question number and id", () => {
    expect(
      sortProblemsByQuestionNumber([
        problem("q39", 39),
        problem("b", null),
        problem("a", null),
        problem("q35", 35),
        problem("q38", 38),
      ]).map((item) => item.id),
    ).toEqual(["q35", "q38", "q39", "a", "b"]);
  });

  test("merges a problem into the previous one and keeps both regions", () => {
    const merged = mergeProblemWithPrevious(
      [problem("q35", 35, 1), problem("fig", 36, 1)],
      1,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.regions).toHaveLength(2);
    expect(merged[0]?.questionNumber).toBe(35);
    expect(merged[0]?.extractedText).toBe("q35\nfig");
  });

  test("keeps a missing-continuation mark when merging", () => {
    const merged = mergeProblemWithPrevious(
      [
        problem("q35", 35, 1, "missing-continuation"),
        problem("fig", 36, 1, "complete"),
      ],
      1,
    );
    expect(merged[0]?.completeness).toBe("missing-continuation");
  });

  test("does not merge the first problem or an out-of-range index", () => {
    const problems = [problem("q35", 35), problem("q38", 38)];
    expect(mergeProblemWithPrevious(problems, 0)).toBe(problems);
    expect(mergeProblemWithPrevious(problems, 2)).toBe(problems);
  });

  test("does not duplicate identical extracted text when merging", () => {
    const merged = mergeProblemWithPrevious(
      [
        problem("q35", 35, 1, "complete", "35. 如下圖"),
        problem("fig", null, 1, "complete", "35. 如下圖"),
      ],
      1,
    );
    expect(merged[0]?.extractedText).toBe("35. 如下圖");
  });

  test("drops blank extracted text when merging", () => {
    const merged = mergeProblemWithPrevious(
      [problem("q35", 35, 1, "complete", "  "), problem("fig", 36, 1, "complete", "圖")],
      1,
    );
    expect(merged[0]?.extractedText).toBe("圖");
  });

  test("splits a multi-region problem into two listed problems", () => {
    const split = splitProblemAt([problem("q35", 35, 2)], 0);
    expect(split).toHaveLength(2);
    expect(split[0]?.id).toBe("q35-a");
    expect(split[1]?.id).toBe("q35-b");
    expect(split[0]?.regions).toHaveLength(1);
    expect(split[1]?.regions).toHaveLength(1);
    expect(split[1]?.questionNumber).toBeNull();
    expect(split[0]?.extractedText).toBe("q35");
    expect(split[1]?.extractedText).toBe("");
  });

  test("keeps a null question number when splitting", () => {
    const split = splitProblemAt([problem("loose", null, 3)], 0);
    expect(split[1]?.questionNumber).toBeNull();
    expect(split[0]?.regions).toHaveLength(2);
    expect(split[1]?.regions).toHaveLength(1);
  });

  test("leaves a single-region problem unchanged when asked to split", () => {
    const problems = [problem("q39", 39, 1)];
    expect(splitProblemAt(problems, 0)).toBe(problems);
    expect(splitProblemAt(problems, 4)).toBe(problems);
  });

  test("marks a cut-off problem as incomplete but still startable", () => {
    const cutOff = problem("q35", 35, 1, "missing-continuation");
    expect(isCompleteSplitProblem(cutOff)).toBe(false);
    expect(isCompleteSplitProblem(problem("q38", 38))).toBe(true);
    expect(canStartSplitProblem(cutOff)).toBe(true);
    expect(canStartSplitProblem({ ...cutOff, regions: [] })).toBe(false);
  });

  test("re-split keeps the whole batch rather than only new photos", () => {
    expect(
      wholeBatchPhotos([photo("p4", 0, 4)], [photo("p5", 1, 5)]).map(
        (item) => item.id,
      ),
    ).toEqual(["p4", "p5"]);
  });

  test("replaces a photo already in the batch by id", () => {
    const updated = wholeBatchPhotos(
      [photo("p4", 0, 4)],
      [{ ...photo("p4", 0, 4), imageDataUrl: "data:image/png;base64,bbb" }],
    );
    expect(updated).toHaveLength(1);
    expect(updated[0]?.imageDataUrl).toBe("data:image/png;base64,bbb");
  });

  test("finds a started problem by id or question number after re-split", () => {
    expect(findStartedProblem([problem("q35", 35)], null)).toBeNull();
    expect(
      findStartedProblem([problem("q35", 35)], {
        problemId: "q35",
        questionNumber: 35,
        sessionId: "s1",
      })?.id,
    ).toBe("q35");
    expect(
      findStartedProblem([problem("new-35", 35, 2), problem("q38", 38)], {
        problemId: "old-35",
        questionNumber: 35,
        sessionId: "s1",
      })?.id,
    ).toBe("new-35");
    expect(
      findStartedProblem([problem("q38", 38)], {
        problemId: "missing",
        questionNumber: null,
        sessionId: "s1",
      }),
    ).toBeNull();
  });

  test("adds only the missing figure region to a started problem", () => {
    const started = problem("q35", 35, 1, "missing-continuation");
    const updated = {
      ...problem("q35", 35, 2, "complete", "補上圖"),
      regions: [
        started.regions[0]!,
        { photoId: "p5", rect: FULL_CROP_RECT },
      ],
    };
    const next = appendMissingRegions(started, updated);
    expect(next.regions).toHaveLength(2);
    expect(next.completeness).toBe("complete");
    expect(next.extractedText).toBe("補上圖");
  });

  test("keeps started text when the updated text is empty", () => {
    const started = problem("q35", 35, 1, "complete", "原文");
    const next = appendMissingRegions(started, {
      ...started,
      extractedText: "",
    });
    expect(next.extractedText).toBe("原文");
    expect(next.regions).toHaveLength(1);
  });

  test("falls back to one problem per photo", () => {
    const fallback = fallbackSplitFromPhotos([
      photo("a", 0, null),
      photo("b", 1, null),
    ]);
    expect(fallback).toHaveLength(2);
    expect(fallback[0]?.id).toBe("photo-a");
    expect(fallback[1]?.questionNumber).toBe(2);
    expect(fallback[0]?.regions[0]?.rect).toEqual(FULL_CROP_RECT);
  });
});
