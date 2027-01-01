import type { CropRect, ImageMimeType } from "@/features/shared/domain";
import { FULL_CROP_RECT } from "./crop";

export const MISSING_CONTINUATION_MARK = "可能還沒拍到圖";

export type BatchPhoto = {
  id: string;
  mimeType: ImageMimeType;
  imageDataUrl: string;
  uploadIndex: number;
  pageNumber: number | null;
};

export type ProblemRegion = {
  photoId: string;
  rect: CropRect;
};

export type SplitProblemCompleteness = "complete" | "missing-continuation";

export type SplitProblem = {
  id: string;
  questionNumber: number | null;
  regions: ProblemRegion[];
  completeness: SplitProblemCompleteness;
  extractedText: string;
};

export type SplitBatch = {
  photos: BatchPhoto[];
  problems: SplitProblem[];
};

export type StartedProblemProgress = {
  problemId: string;
  questionNumber: number | null;
  sessionId: string;
};

export function sortProblemsByQuestionNumber(
  problems: SplitProblem[],
): SplitProblem[] {
  return [...problems].sort((left, right) => {
    const leftNumber = left.questionNumber ?? Number.POSITIVE_INFINITY;
    const rightNumber = right.questionNumber ?? Number.POSITIVE_INFINITY;
    if (leftNumber !== rightNumber) {
      return leftNumber - rightNumber;
    }
    return left.id.localeCompare(right.id);
  });
}

export function orderPhotosForReading(photos: BatchPhoto[]): BatchPhoto[] {
  return [...photos].sort((left, right) => {
    const leftPage = left.pageNumber ?? Number.POSITIVE_INFINITY;
    const rightPage = right.pageNumber ?? Number.POSITIVE_INFINITY;
    if (leftPage !== rightPage) {
      return leftPage - rightPage;
    }
    return left.uploadIndex - right.uploadIndex;
  });
}

export function mergeProblemWithPrevious(
  problems: SplitProblem[],
  index: number,
): SplitProblem[] {
  if (index <= 0 || index >= problems.length) {
    return problems;
  }
  const previous = problems[index - 1]!;
  const current = problems[index]!;
  const merged: SplitProblem = {
    id: previous.id,
    questionNumber: previous.questionNumber,
    regions: [...previous.regions, ...current.regions],
    completeness:
      previous.completeness === "missing-continuation" ||
      current.completeness === "missing-continuation"
        ? "missing-continuation"
        : "complete",
    extractedText: joinExtractedText(previous.extractedText, current.extractedText),
  };
  return [...problems.slice(0, index - 1), merged, ...problems.slice(index + 1)];
}

export function splitProblemAt(
  problems: SplitProblem[],
  index: number,
): SplitProblem[] {
  const current = problems[index];
  if (!current || current.regions.length < 2) {
    return problems;
  }
  const midpoint = Math.ceil(current.regions.length / 2);
  const first: SplitProblem = {
    ...current,
    id: `${current.id}-a`,
    regions: current.regions.slice(0, midpoint),
  };
  const second: SplitProblem = {
    ...current,
    id: `${current.id}-b`,
    questionNumber: null,
    regions: current.regions.slice(midpoint),
    extractedText: "",
  };
  return [
    ...problems.slice(0, index),
    first,
    second,
    ...problems.slice(index + 1),
  ];
}

export function canStartSplitProblem(problem: SplitProblem): boolean {
  return problem.regions.length > 0;
}

export function isCompleteSplitProblem(problem: SplitProblem): boolean {
  return problem.completeness === "complete";
}

export function findStartedProblem(
  problems: SplitProblem[],
  started: StartedProblemProgress | null,
): SplitProblem | null {
  if (!started) {
    return null;
  }
  return (
    problems.find((problem) => problem.id === started.problemId) ??
    problems.find(
      (problem) =>
        started.questionNumber !== null &&
        problem.questionNumber === started.questionNumber,
    ) ??
    null
  );
}

export function appendMissingRegions(
  started: SplitProblem,
  updated: SplitProblem,
): SplitProblem {
  const seen = new Set(
    started.regions.map((region) => regionKey(region)),
  );
  const extra = updated.regions.filter(
    (region) => !seen.has(regionKey(region)),
  );
  return {
    ...started,
    regions: [...started.regions, ...extra],
    completeness: updated.completeness,
    extractedText: updated.extractedText || started.extractedText,
  };
}

export function wholeBatchPhotos(
  previous: BatchPhoto[],
  incoming: BatchPhoto[],
): BatchPhoto[] {
  const byId = new Map<string, BatchPhoto>();
  for (const photo of previous) {
    byId.set(photo.id, photo);
  }
  for (const photo of incoming) {
    byId.set(photo.id, photo);
  }
  return orderPhotosForReading([...byId.values()]);
}

export function fallbackSplitFromPhotos(photos: BatchPhoto[]): SplitProblem[] {
  return sortProblemsByQuestionNumber(
    photos.map((photo, index) => ({
      id: `photo-${photo.id}`,
      questionNumber: index + 1,
      regions: [{ photoId: photo.id, rect: FULL_CROP_RECT }],
      completeness: "complete" as const,
      extractedText: "",
    })),
  );
}

function joinExtractedText(left: string, right: string): string {
  const parts = [left, right]
    .map((text) => text.trim())
    .filter((text) => text.length > 0);
  return [...new Set(parts)].join("\n");
}

function regionKey(region: ProblemRegion): string {
  return `${region.photoId}:${region.rect.x}:${region.rect.y}:${region.rect.width}:${region.rect.height}`;
}
