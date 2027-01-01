import { expect, type Page } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const PAGE4_WIDTH = 800;
export const PAGE4_HEIGHT = 1000;
export const PAGE5_WIDTH = 820;
export const PAGE5_HEIGHT = 1000;

export const Q35_TEXT = "35. 如下圖，鋪色部分的周長大約是多少公分？";
export const Q38_LEFT_TEXT = "相差多少平方公";
export const Q38_RIGHT_TEXT = "分？";
export const Q39_TEXT = "39. 右欄下一題";
export const MISSING_FIGURE_MARK = "可能還沒拍到圖";

export const MARKER = {
  q35Text: { r: 220, g: 40, b: 40 },
  q35Figure: { r: 40, g: 80, b: 220 },
  q38Left: { r: 40, g: 180, b: 80 },
  q38Right: { r: 220, g: 180, b: 40 },
  q39: { r: 160, g: 40, b: 180 },
} as const;

type ExamPageKind = "page4" | "page5";

const fixtureDir = mkdtempSync(path.join(tmpdir(), "slice2c-exam-"));

export async function examPageFile(
  page: Page,
  kind: ExamPageKind,
): Promise<string> {
  const filePath = path.join(fixtureDir, `${kind}.png`);
  const dataUrl = await page.evaluate(
    ({ kind: pageKind, q35Text, q38Left, q38Right, q39Text }) => {
      const canvas = document.createElement("canvas");
      const isPage4 = pageKind === "page4";
      canvas.width = isPage4 ? 800 : 820;
      canvas.height = 1000;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("canvas unavailable");
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#222222";
      context.font = "28px sans-serif";
      context.fillText(isPage4 ? "第 4 頁" : "第 5 頁", 32, 48);

      if (isPage4) {
        context.fillStyle = "#dddddd";
        context.fillRect(40, 80, 720, 120);
        context.fillStyle = "#222222";
        context.fillText("34. 上一題", 56, 150);
        context.fillStyle = "rgb(220, 40, 40)";
        context.fillRect(40, 820, 720, 140);
        context.fillStyle = "#ffffff";
        context.font = "22px sans-serif";
        context.fillText(q35Text, 52, 900);
      } else {
        context.fillStyle = "rgb(40, 80, 220)";
        context.fillRect(40, 70, 740, 180);
        context.fillStyle = "#ffffff";
        context.fillText("第 35 題的圖", 56, 170);

        context.fillStyle = "#f4f4f4";
        context.fillRect(30, 270, 370, 700);
        context.fillRect(420, 270, 370, 700);

        context.fillStyle = "rgb(40, 180, 80)";
        context.fillRect(40, 820, 350, 140);
        context.fillStyle = "#ffffff";
        context.font = "22px sans-serif";
        context.fillText("38. 兩圖面積", 52, 870);
        context.fillText(q38Left, 52, 910);

        context.fillStyle = "rgb(220, 180, 40)";
        context.fillRect(430, 280, 350, 80);
        context.fillStyle = "#222222";
        context.fillText(q38Right, 450, 330);

        context.fillStyle = "rgb(160, 40, 180)";
        context.fillRect(430, 380, 350, 120);
        context.fillStyle = "#ffffff";
        context.fillText(q39Text, 450, 450);
      }

      return canvas.toDataURL("image/png");
    },
    {
      kind,
      q35Text: Q35_TEXT,
      q38Left: Q38_LEFT_TEXT,
      q38Right: Q38_RIGHT_TEXT,
      q39Text: Q39_TEXT,
    },
  );
  const comma = dataUrl.indexOf(",");
  writeFileSync(filePath, Buffer.from(dataUrl.slice(comma + 1), "base64"));
  return filePath;
}

export async function imageContainsMarker(
  page: Page,
  image: ReturnType<Page["locator"]>,
  marker: { r: number; g: number; b: number },
): Promise<boolean> {
  const handle = await image.elementHandle();
  expect(handle).toBeTruthy();
  return page.evaluate(
    async ({ selectorMarker, img }) => {
      const imageElement = img as HTMLImageElement;
      if (!imageElement?.src) {
        return false;
      }
      const bitmap = await createImageBitmap(await (await fetch(imageElement.src)).blob());
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) {
        return false;
      }
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let index = 0; index < pixels.length; index += 16) {
        const red = pixels[index] ?? 0;
        const green = pixels[index + 1] ?? 0;
        const blue = pixels[index + 2] ?? 0;
        if (
          Math.abs(red - selectorMarker.r) < 45 &&
          Math.abs(green - selectorMarker.g) < 45 &&
          Math.abs(blue - selectorMarker.b) < 45
        ) {
          return true;
        }
      }
      return false;
    },
    { selectorMarker: marker, img: handle },
  );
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
