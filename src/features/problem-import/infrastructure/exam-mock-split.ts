import { readRasterSize } from "./raster-size";
import type { BatchPhoto, ProblemRegion, SplitProblem } from "../domain/split";
import { sortProblemsByQuestionNumber } from "../domain/split";

const PAGE4_SIZES = [
  { width: 1991, height: 2732 },
  { width: 1493, height: 2048 },
];
const PAGE5_SIZES = [
  { width: 2001, height: 2827 },
  { width: 1450, height: 2048 },
];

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

  const problems: SplitProblem[] = [];
  if (page4) {
    problems.push({
      id: "q34",
      questionNumber: 34,
      regions: [
        region(page4.id, { x: 0.5, y: 0.68, width: 0.48, height: 0.18 }),
      ],
      completeness: "complete",
      extractedText:
        "34. 國文的腳踏車輪子半徑為 30 公分，他從家門口騎到學校要花 5 分鐘。每分鐘輪子轉 40 圈，國文家到學校的距離大約是多少公尺？",
    });
    problems.push({
      id: "q35",
      questionNumber: 35,
      regions: page5
        ? [
            region(page4.id, { x: 0.5, y: 0.87, width: 0.48, height: 0.11 }),
            region(page5.id, { x: 0.02, y: 0.01, width: 0.48, height: 0.23 }),
          ]
        : [region(page4.id, { x: 0.5, y: 0.87, width: 0.48, height: 0.11 })],
      completeness: page5 ? "complete" : "missing-continuation",
      extractedText: "35. 如下圖，鋪色部分的周長大約是多少公分？",
    });
  }
  if (page5) {
    problems.push({
      id: "q38",
      questionNumber: 38,
      regions: [
        region(page5.id, { x: 0.02, y: 0.85, width: 0.48, height: 0.13 }),
        region(page5.id, { x: 0.5, y: 0.07, width: 0.22, height: 0.05 }),
      ],
      completeness: "complete",
      extractedText:
        "38. 有兩條長 125.6 公分的繩子，分別圍成一個正方形和一個圓形，這兩個圖形的面積大約相差多少平方公分？",
    });
    problems.push({
      id: "q39",
      questionNumber: 39,
      regions: [
        region(page5.id, { x: 0.5, y: 0.14, width: 0.48, height: 0.22 }),
      ],
      completeness: "complete",
      extractedText:
        "39. 如下圖，ABCD 是正方形，鋪色部分的面積大約是多少平方公分？",
    });
  }
  return sortProblemsByQuestionNumber(problems);
}

function classifyExamPhoto(photo: BatchPhoto): "page4" | "page5" | "other" {
  const size = readRasterSize(photo.imageDataUrl);
  if (!size) {
    return "other";
  }
  if (matchesAnySize(size, PAGE4_SIZES)) {
    return "page4";
  }
  if (matchesAnySize(size, PAGE5_SIZES)) {
    return "page5";
  }
  return "other";
}

function matchesAnySize(
  size: { width: number; height: number },
  expected: Array<{ width: number; height: number }>,
): boolean {
  return expected.some(
    (candidate) =>
      Math.abs(size.width - candidate.width) <= 24 &&
      Math.abs(size.height - candidate.height) <= 24,
  );
}

function region(
  photoId: string,
  rect: ProblemRegion["rect"],
): ProblemRegion {
  return { photoId, rect };
}
