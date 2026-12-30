import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const worksheetImage = path.join(
  __dirname,
  "fixtures",
  "elementary-worksheet.jpg",
);

const PROBLEM_8_CROP = {
  nw: { x: 0.49, y: 0.25 },
  ne: { x: 0.97, y: 0.25 },
  sw: { x: 0.49, y: 0.46 },
  se: { x: 0.97, y: 0.46 },
} as const;

async function dragHandleTo(
  page: Page,
  testId: string,
  nx: number,
  ny: number,
) {
  const image = page.getByAltText("待框選的題目圖片");
  await expect(image).toBeVisible();
  const imageBox = await image.boundingBox();
  const handle = page.getByTestId(testId);
  const handleBox = await handle.boundingBox();
  if (!imageBox || !handleBox) {
    throw new Error(`missing crop geometry for ${testId}`);
  }
  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    imageBox.x + nx * imageBox.width,
    imageBox.y + ny * imageBox.height,
    { steps: 16 },
  );
  await page.mouse.up();
}

async function imageSizeFromDataUrl(page: Page, dataUrl: string) {
  return page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  }, dataUrl);
}

test("cropping one problem from a real worksheet saves a 試卷 card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await page.getByTestId("problem-file-input").setInputFiles(worksheetImage);
  await expect(page.getByTestId("image-cropper")).toBeVisible();
  await page.getByRole("button", { name: "試卷" }).click();
  await expect(page.getByRole("button", { name: "試卷" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const worksheet = page.getByAltText("待框選的題目圖片");
  await expect(worksheet).toBeVisible();
  const original = await worksheet.evaluate((node) => {
    if (!(node instanceof HTMLImageElement)) {
      throw new Error("worksheet image missing");
    }
    return { width: node.naturalWidth, height: node.naturalHeight };
  });

  await dragHandleTo(page, "crop-handle-nw", PROBLEM_8_CROP.nw.x, PROBLEM_8_CROP.nw.y);
  await dragHandleTo(page, "crop-handle-ne", PROBLEM_8_CROP.ne.x, PROBLEM_8_CROP.ne.y);
  await dragHandleTo(page, "crop-handle-sw", PROBLEM_8_CROP.sw.x, PROBLEM_8_CROP.sw.y);
  await dragHandleTo(page, "crop-handle-se", PROBLEM_8_CROP.se.x, PROBLEM_8_CROP.se.y);

  const importRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/api/problem/import") &&
      request.method() === "POST",
  );
  await page.getByRole("button", { name: "框選這題並開始" }).click();
  const request = await importRequest;
  const payload = request.postDataJSON() as { imageDataUrl?: string };
  expect(payload.imageDataUrl).toMatch(/^data:image\/(png|jpeg);base64,/);
  const cropped = await imageSizeFromDataUrl(page, payload.imageDataUrl ?? "");
  expect(cropped.width).toBeLessThan(original.width * 0.6);
  expect(cropped.height).toBeLessThan(original.height * 0.6);

  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
  await page.getByRole("button", { name: "← 學習中心" }).click();
  await expect(page.getByRole("heading", { name: "學習中心" })).toBeVisible();
  await page.getByRole("button", { name: "試卷", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /試卷.*一元一次方程式.*解題中/ }),
  ).toBeVisible();
});
