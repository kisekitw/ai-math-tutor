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
): SplitProblem {
  return {
    id,
    questionNumber,
    regions: Array.from({ length: regionCount }, (_, index) => ({
      photoId: `${id}-${index}`,
      rect: FULL_CROP_RECT,
    })),
    completeness,
    extractedText: id,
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

  test("sorts split problems by question number", () => {
    expect(
      sortProblemsByQuestionNumber([
        problem("q39", 39),
        problem("q35", 35),
        problem("q38", 38),
      ]).map((item) => item.questionNumber),
    ).toEqual([35, 38, 39]);
  });

  test("merges a problem into the previous one and keeps both regions", () => {
    const merged = mergeProblemWithPrevious(
      [problem("q35", 35, 1), problem("fig", 36, 1)],
      1,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.regions).toHaveLength(2);
    expect(merged[0]?.questionNumber).toBe(35);
  });

  test("does not merge the first problem", () => {
    const problems = [problem("q35", 35), problem("q38", 38)];
    expect(mergeProblemWithPrevious(problems, 0)).toEqual(problems);
  });

  test("splits a multi-region problem into two listed problems", () => {
    const split = splitProblemAt([problem("q35", 35, 2)], 0);
    expect(split).toHaveLength(2);
    expect(split[0]?.regions).toHaveLength(1);
    expect(split[1]?.regions).toHaveLength(1);
  });

  test("leaves a single-region problem unchanged when asked to split", () => {
    const problems = [problem("q39", 39, 1)];
    expect(splitProblemAt(problems, 0)).toEqual(problems);
  });

  test("marks a cut-off problem as incomplete", () => {
    const cutOff = problem("q35", 35, 1, "missing-continuation");
    expect(isCompleteSplitProblem(cutOff)).toBe(false);
    expect(canStartSplitProblem(cutOff)).toBe(true);
  });

  test("re-split keeps the whole batch rather than only new photos", () => {
    expect(
      wholeBatchPhotos([photo("p4", 0, 4)], [photo("p5", 1, 5)]).map(
        (item) => item.id,
      ),
    ).toEqual(["p4", "p5"]);
  });

  test("finds a started problem by question number after re-split", () => {
    const found = findStartedProblem(
      [problem("new-35", 35, 2), problem("q38", 38)],
      { problemId: "old-35", questionNumber: 35, sessionId: "s1" },
    );
    expect(found?.id).toBe("new-35");
  });

  test("adds only the missing figure region to a started problem", () => {
    const started = problem("q35", 35, 1, "missing-continuation");
    const updated = problem("q35", 35, 2, "complete");
    const next = appendMissingRegions(started, updated);
    expect(next.regions).toHaveLength(2);
    expect(next.completeness).toBe("complete");
  });

  test("falls back to one problem per photo", () => {
    expect(fallbackSplitFromPhotos([photo("a", 0, null)])).toHaveLength(1);
  });
});
