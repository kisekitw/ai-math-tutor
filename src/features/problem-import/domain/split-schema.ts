import {
  IMAGE_REQUIRED_MESSAGE,
  MODEL_RESPONSE_MESSAGE,
  parseImageDataUrl,
} from "@/features/shared/domain";
import type { CropRect, ImageMimeType, ParseResult } from "@/features/shared/domain";
import { clampCropRect } from "./crop";
import {
  sortProblemsByQuestionNumber,
  type BatchPhoto,
  type SplitProblem,
} from "./split";

export type SplitProblemsRequest = {
  photos: BatchPhoto[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseSplitProblemsRequest(
  raw: unknown,
): ParseResult<SplitProblemsRequest> {
  if (!isRecord(raw) || !Array.isArray(raw.photos) || raw.photos.length === 0) {
    return { ok: false, error: IMAGE_REQUIRED_MESSAGE };
  }

  const photos: BatchPhoto[] = [];
  for (const [index, item] of raw.photos.entries()) {
    if (!isRecord(item) || typeof item.id !== "string" || item.id.trim() === "") {
      return { ok: false, error: IMAGE_REQUIRED_MESSAGE };
    }
    const parsed = parseImageDataUrl(item.imageDataUrl, item.mimeType);
    if (!parsed.ok) {
      return parsed;
    }
    const pageNumber =
      typeof item.pageNumber === "number" && Number.isInteger(item.pageNumber)
        ? item.pageNumber
        : null;
    photos.push({
      id: item.id.trim(),
      mimeType: parsed.value.mimeType,
      imageDataUrl: parsed.value.imageDataUrl,
      uploadIndex:
        typeof item.uploadIndex === "number" && Number.isInteger(item.uploadIndex)
          ? item.uploadIndex
          : index,
      pageNumber,
    });
  }

  return { ok: true, value: { photos } };
}

export function parseSplitProblemsResponse(
  raw: unknown,
  photos: BatchPhoto[],
): ParseResult<SplitProblem[]> {
  if (!isRecord(raw) || !Array.isArray(raw.problems) || raw.problems.length === 0) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }
  const photoIds = new Set(photos.map((photo) => photo.id));
  const problems: SplitProblem[] = [];
  for (const [index, item] of raw.problems.entries()) {
    if (!isRecord(item) || !Array.isArray(item.regions) || item.regions.length === 0) {
      return { ok: false, error: MODEL_RESPONSE_MESSAGE };
    }
    const regions = [];
    for (const region of item.regions) {
      if (!isRecord(region) || typeof region.photoId !== "string") {
        return { ok: false, error: MODEL_RESPONSE_MESSAGE };
      }
      if (!photoIds.has(region.photoId) || !isCropRect(region.rect)) {
        return { ok: false, error: MODEL_RESPONSE_MESSAGE };
      }
      regions.push({
        photoId: region.photoId,
        rect: clampCropRect(region.rect),
      });
    }
    const completeness =
      item.completeness === "missing-continuation"
        ? "missing-continuation"
        : "complete";
    problems.push({
      id:
        typeof item.id === "string" && item.id.trim() !== ""
          ? item.id.trim()
          : `problem-${index + 1}`,
      questionNumber:
        typeof item.questionNumber === "number" &&
        Number.isInteger(item.questionNumber)
          ? item.questionNumber
          : null,
      regions,
      completeness,
      extractedText:
        typeof item.extractedText === "string" ? item.extractedText.trim() : "",
    });
  }
  return { ok: true, value: sortProblemsByQuestionNumber(problems) };
}

function isCropRect(value: unknown): value is CropRect {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.x === "number" &&
    typeof value.y === "number" &&
    typeof value.width === "number" &&
    typeof value.height === "number"
  );
}

export type { ImageMimeType };
