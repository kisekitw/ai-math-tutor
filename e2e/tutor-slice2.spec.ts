import { expect, test, type Page } from "@playwright/test";
import { chooseProblemImage, importProblem } from "./helpers";

async function countDarkPixels(page: Page) {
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
    let dark = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] < 60 && pixels[index + 1] < 60 && pixels[index + 2] < 60) {
        dark += 1;
      }
    }
    return dark;
  });
}

async function drawStroke(page: Page) {
  const canvas = page.getByLabel("手寫計算紙");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 90, { steps: 12 });
  await page.mouse.up();
}

test("cropping an exam problem persists in the learning center after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await chooseProblemImage(page);
  await page.getByRole("button", { name: "試卷" }).click();
  await expect(page.getByRole("button", { name: "試卷" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const handle = page.getByTestId("crop-handle-se");
  const handleBox = await handle.boundingBox();
  if (!handleBox) {
    throw new Error("crop handle missing");
  }
  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handleBox.x - 24, handleBox.y - 24, { steps: 8 });
  await page.mouse.up();

  await page.getByRole("button", { name: "框選這題並開始" }).click();
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
  await expect(page.getByText("解題中")).toBeVisible();

  await page.getByRole("button", { name: "給我提示" }).click();
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "學習中心" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /試卷.*一元一次方程式.*解題中/ }),
  ).toBeVisible();
  await expect(page.getByText("一元一次方程式")).toBeVisible();
  await expect(
    page.getByText("解方程式：2x + 3 = 11。請寫出計算過程。"),
  ).toBeVisible();
  await expect(page.getByText("解題中")).toBeVisible();
});

test("switching problems keeps each session's turns and a clean canvas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await importProblem(page, { sourceKind: "作業" });
  await expect(page.getByText("第 1 / 1 題")).toBeVisible();
  await drawStroke(page);
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
  await page.getByRole("button", { name: "給我提示" }).click();
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();

  await page.getByRole("button", { name: "← 學習中心" }).click();
  await expect(page.getByRole("heading", { name: "學習中心" })).toBeVisible();
  await importProblem(page, { sourceKind: "試卷" });
  await expect(page.getByText("第 2 / 2 題")).toBeVisible();
  await expect(page.getByText("左邊現在是 2x + 3。")).toHaveCount(0);
  expect(await countDarkPixels(page)).toBeLessThan(20);

  await page.getByRole("button", { name: "上一題" }).click();
  await expect(page.getByText("第 1 / 2 題")).toBeVisible();
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();
  await expect(page.getByTestId("problem-preview")).toHaveText(
    "解方程式：2x + 3 = 11。請寫出計算過程。",
  );
  expect(await countDarkPixels(page)).toBeLessThan(20);

  await page.getByRole("button", { name: "下一題" }).click();
  await expect(page.getByText("第 2 / 2 題")).toBeVisible();
  await expect(page.getByText("左邊現在是 2x + 3。")).toHaveCount(0);
});
