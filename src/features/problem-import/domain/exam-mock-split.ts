import { readRasterSize } from "./raster-size";
import type { BatchPhoto, ProblemRegion, SplitProblem } from "./split";
import { orderPhotosForReading, sortProblemsByQuestionNumber } from "./split";

const PAGE4_WIDTH = 800;
const PAGE5_WIDTH = 820;

export function mockSplitExamBatch(photos: BatchPhoto[]): SplitProblem[] | null {
  const classified = photos.map((photo) => ({
    photo,
    kind: classifyExamPhoto(photo),
  }));
  const page4 = classified.find((item) => item.kind === "page4")?.photo;
  const page5 = classified.find((item) => item.kind === "page5")?.photo;
  if (!page4 && !page5) {
    return null;
  }

  const ordered = orderPhotosForReading(
    photos.map((photo) => ({
      ...photo,
      pageNumber:
        classifyExamPhoto(photo) === "page4"
          ? 4
          : classifyExamPhoto(photo) === "page5"
            ? 5
            : photo.pageNumber,
    })),
  );
  void ordered;

  const problems: SplitProblem[] = [];
  if (page4) {
    problems.push({
      id: "q34",
      questionNumber: 34,
      regions: [
        region(page4.id, { x: 0.05, y: 0.08, width: 0.9, height: 0.12 }),
      ],
      completeness: "complete",
      extractedText: "34. 上一題",
    });
    problems.push({
      id: "q35",
      questionNumber: 35,
      regions: page5
        ? [
            region(page4.id, { x: 0.05, y: 0.82, width: 0.9, height: 0.14 }),
            region(page5.id, { x: 0.0488, y: 0.07, width: 0.9024, height: 0.18 }),
          ]
        : [region(page4.id, { x: 0.05, y: 0.82, width: 0.9, height: 0.14 })],
      completeness: page5 ? "complete" : "missing-continuation",
      extractedText: "35. 如下圖，鋪色部分的周長大約是多少公分？",
    });
  }
  if (page5) {
    problems.push({
      id: "q38",
      questionNumber: 38,
      regions: [
        region(page5.id, { x: 0.0488, y: 0.82, width: 0.4268, height: 0.14 }),
        region(page5.id, { x: 0.5244, y: 0.28, width: 0.4268, height: 0.08 }),
      ],
      completeness: "complete",
      extractedText: "38. 兩圖面積相差多少平方公分？",
    });
    problems.push({
      id: "q39",
      questionNumber: 39,
      regions: [
        region(page5.id, { x: 0.5244, y: 0.38, width: 0.4268, height: 0.12 }),
      ],
      completeness: "complete",
      extractedText: "39. 右欄下一題",
    });
  }
  return sortProblemsByQuestionNumber(problems);
}

function classifyExamPhoto(photo: BatchPhoto): "page4" | "page5" | "other" {
  const size = readRasterSize(photo.imageDataUrl);
  if (!size) {
    return "other";
  }
  if (Math.abs(size.width - PAGE4_WIDTH) <= 8 && size.height >= 900) {
    return "page4";
  }
  if (Math.abs(size.width - PAGE5_WIDTH) <= 8 && size.height >= 900) {
    return "page5";
  }
  return "other";
}

function region(
  photoId: string,
  rect: ProblemRegion["rect"],
): ProblemRegion {
  return { photoId, rect };
}
