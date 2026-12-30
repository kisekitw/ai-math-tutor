import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const problemImage = path.join(__dirname, "fixtures", "problem.png");

async function countCoralPixels(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas[aria-label="手寫計算紙"]');
    if (!(canvas instanceof HTMLCanvasElement)) {
      return 0;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return 0;
    }
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let coral = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      if (red > 180 && green > 50 && green < 140 && blue > 30 && blue < 110) {
        coral += 1;
      }
    }
    return coral;
  });
}

async function drawStroke(page: Page) {
  const canvas = page.getByLabel("手寫計算紙");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  await page.mouse.move(box.x + 48, box.y + 56);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 96, { steps: 12 });
  await page.mouse.up();
}

test("coral pen draws coral strokes that survive resize and tab switch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("problem-file-input").setInputFiles(problemImage);
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();

  const coralPen = page.getByRole("button", { name: "珊瑚紅筆" });
  await expect(coralPen).toBeVisible();
  await expect(coralPen).toHaveAttribute("aria-label", "珊瑚紅筆");
  await expect(coralPen).toHaveAttribute("title", "珊瑚紅筆");
  await coralPen.click();
  await expect(coralPen).toHaveAttribute("aria-pressed", "true");

  await drawStroke(page);
  const coralBefore = await countCoralPixels(page);
  expect(coralBefore).toBeGreaterThan(20);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "珊瑚紅筆" })).toBeVisible();
  const coralAfterResize = await countCoralPixels(page);
  expect(coralAfterResize).toBeGreaterThan(20);

  await page.getByRole("button", { name: "家教對話" }).click();
  await page.getByRole("button", { name: "計算紙" }).click();
  const coralAfterTab = await countCoralPixels(page);
  expect(coralAfterTab).toBeGreaterThan(20);
});
