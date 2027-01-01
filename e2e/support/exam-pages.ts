import { expect, type Page } from "@playwright/test";
import path from "node:path";

export const Q35_TEXT = "35. 如下圖，鋪色部分的周長大約是多少公分？";
export const Q38_LEFT_TEXT = "相差多少平方公";
export const Q38_RIGHT_TEXT = "分？";
export const Q39_TEXT = "39. 如下圖，ABCD 是正方形";
export const MISSING_FIGURE_MARK = "可能還沒拍到圖";

type ExamPageKind = "page4" | "page5";

export async function examPageFile(
  _page: Page,
  kind: ExamPageKind,
): Promise<string> {
  return path.join(
    __dirname,
    "..",
    "fixtures",
    kind === "page4" ? "exam-page4.jpg" : "exam-page5.jpg",
  );
}

export async function imageHasInk(
  page: Page,
  image: ReturnType<Page["locator"]>,
): Promise<boolean> {
  const stats = await imageStats(page, image);
  return stats.inkCount > 20;
}

export async function imageHasShadedFigure(
  page: Page,
  image: ReturnType<Page["locator"]>,
): Promise<boolean> {
  const stats = await imageStats(page, image);
  return stats.shadedCount > 20;
}

export async function imageLooksLikeQuestion39Figure(
  page: Page,
  image: ReturnType<Page["locator"]>,
): Promise<boolean> {
  const stats = await imageStats(page, image);
  return stats.shadedCount > 80 && stats.heightRatio > 0.7;
}

async function imageStats(
  page: Page,
  image: ReturnType<Page["locator"]>,
): Promise<{
  inkCount: number;
  shadedCount: number;
  heightRatio: number;
}> {
  const handle = await image.elementHandle();
  expect(handle).toBeTruthy();
  return page.evaluate(async (img) => {
    const imageElement = img as HTMLImageElement;
    if (!imageElement?.src) {
      return { inkCount: 0, shadedCount: 0, heightRatio: 0 };
    }
    const bitmap = await createImageBitmap(
      await (await fetch(imageElement.src)).blob(),
    );
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) {
      return { inkCount: 0, shadedCount: 0, heightRatio: 0 };
    }
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let ink = 0;
    let shaded = 0;
    for (let index = 0; index < pixels.length; index += 16) {
      const red = pixels[index] ?? 0;
      const green = pixels[index + 1] ?? 0;
      const blue = pixels[index + 2] ?? 0;
      const max = Math.max(red, green, blue);
      const min = Math.min(red, green, blue);
      if (max < 200) {
        ink += 1;
      }
      if (max - min < 24 && max >= 90 && max <= 220) {
        shaded += 1;
      }
    }
    return {
      inkCount: ink,
      shadedCount: shaded,
      heightRatio:
        bitmap.width === 0 ? 0 : bitmap.height / Math.max(bitmap.width, 1),
    };
  }, handle);
}

export async function stackedRegionCount(
  page: Page,
  image: ReturnType<Page["locator"]>,
): Promise<number> {
  const box = await image.boundingBox();
  expect(box).toBeTruthy();
  const natural = await image.evaluate((node) => {
    const imageElement = node as HTMLImageElement;
    return {
      width: imageElement.naturalWidth,
      height: imageElement.naturalHeight,
    };
  });
  if (natural.width <= 0) {
    return 0;
  }
  return natural.height / natural.width;
}
