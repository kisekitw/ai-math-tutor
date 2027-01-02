import { expect, test, type Page } from "@playwright/test";
import { importProblem } from "./helpers";

async function canvasBox(page: Page) {
  const box = await page.getByLabel("手寫計算紙").boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  return box;
}

async function readCanvas(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas[aria-label="手寫計算紙"]');
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error("missing canvas");
    }
    return {
      strokeCount: Number(canvas.dataset.strokeCount ?? "0"),
      offsetX: Number(canvas.dataset.offsetX ?? "0"),
      offsetY: Number(canvas.dataset.offsetY ?? "0"),
    };
  });
}

async function strokeWithContact(
  page: Page,
  size: { width: number; height: number },
) {
  const box = await canvasBox(page);
  const canvas = page.getByLabel("手寫計算紙");
  const from = { x: box.x + 48, y: box.y + 24 };
  const to = { x: box.x + 160, y: box.y + 48 };
  for (const [type, point] of [
    ["pointerdown", from],
    ["pointermove", to],
    ["pointerup", to],
  ] as const) {
    await canvas.dispatchEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: "touch",
      clientX: point.x,
      clientY: point.y,
      width: size.width,
      height: size.height,
      buttons: type === "pointerup" ? 0 : 1,
      isPrimary: true,
    });
  }
}

test("phone finger contact writes when the pen is selected", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await importProblem(page);

  await expect(page.getByRole("button", { name: "畫筆" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "✋ 抓手" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  const before = await readCanvas(page);
  await strokeWithContact(page, { width: 50, height: 50 });
  const after = await readCanvas(page);
  expect(after.strokeCount).toBe(before.strokeCount + 1);
});

test("phone finger contact pans when the hand tool is selected", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await importProblem(page);

  await page.getByRole("button", { name: "✋ 抓手" }).click();
  await expect(page.getByRole("button", { name: "✋ 抓手" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const before = await readCanvas(page);
  await strokeWithContact(page, { width: 50, height: 50 });
  const after = await readCanvas(page);
  expect(after.strokeCount).toBe(before.strokeCount);
  expect(after.offsetX !== before.offsetX || after.offsetY !== before.offsetY).toBe(
    true,
  );
});
