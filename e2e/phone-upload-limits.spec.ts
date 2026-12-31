import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  closePhoneUploadWorld,
  openBlankDesktopImport,
  openPhoneUploadPageFromQr,
  openPhoneUploadWorld,
  openQrDialog,
  problemPhoto,
  worksheetPhoto,
} from "./support/phone-upload";

test("a phone photo over 5MB is compressed and can enter crop and import", async ({
  browser,
  page,
}) => {
  const world = await openPhoneUploadWorld(browser, page);
  await openBlankDesktopImport(world);
  await openQrDialog(world);
  await openPhoneUploadPageFromQr(world);
  await expect(world.phone.getByTestId("phone-camera-input")).toBeVisible();

  const largeJpeg = await world.phone.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 3200;
    canvas.height = 2400;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("canvas unavailable");
    }
    const image = context.createImageData(canvas.width, canvas.height);
    for (let index = 0; index < image.data.length; index += 4) {
      image.data[index] = index % 251;
      image.data[index + 1] = (index * 3) % 241;
      image.data[index + 2] = (index * 7) % 239;
      image.data[index + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (next) => {
          if (!next) {
            reject(new Error("jpeg encode failed"));
            return;
          }
          resolve(next);
        },
        "image/jpeg",
        0.95,
      );
    });
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (const value of bytes) {
      binary += String.fromCharCode(value);
    }
    return {
      byteLength: bytes.byteLength,
      base64: btoa(binary),
    };
  });

  expect(largeJpeg.byteLength).toBeGreaterThan(5 * 1024 * 1024);
  expect(largeJpeg.byteLength).toBeLessThanOrEqual(10 * 1024 * 1024);

  await world.phone.getByTestId("phone-camera-input").setInputFiles({
    name: "phone-large.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(largeJpeg.base64, "base64"),
  });
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
  await expect(
    world.phone.getByText("已傳到電腦 ✓，請回電腦按 🔄 重新整理"),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "🔄 重新整理" }).click();
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible();
  await world.desktop.getByTestId("phone-received-photo-1").click();
  await expect(
    world.desktop.getByRole("heading", { name: "框選這一題" }),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "直接用整張" }).click();
  await expect(world.desktop.getByText("圖片不可超過 5MB")).toHaveCount(0);
  await expect(world.desktop.getByRole("button", { name: "展開題目" })).toBeVisible();

  await closePhoneUploadWorld(page);
});

test("album multi-select still uploads valid photos when one file is not an image", async ({
  browser,
  page,
}) => {
  const world = await openPhoneUploadWorld(browser, page);
  await openBlankDesktopImport(world);
  await openQrDialog(world);
  await openPhoneUploadPageFromQr(world);

  await world.phone.getByTestId("phone-album-input").setInputFiles([
    {
      name: "worksheet.jpg",
      mimeType: "image/jpeg",
      buffer: readFileSync(worksheetPhoto),
    },
    {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not-an-image"),
    },
    {
      name: "problem.png",
      mimeType: "image/png",
      buffer: readFileSync(problemPhoto),
    },
    {
      name: "huge.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 1),
    },
  ]);
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
  await expect(world.phone.locator('p[role="alert"]')).toContainText("notes.txt");
  await expect(world.phone.locator('p[role="alert"]')).toContainText("只支援圖片");
  await expect(world.phone.locator('p[role="alert"]')).toContainText("huge.jpg");
  await expect(world.phone.locator('p[role="alert"]')).toContainText(
    "圖片不可超過 10MB",
  );
  await expect(
    world.phone.getByText("已傳到電腦 ✓，請回電腦按 🔄 重新整理"),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "🔄 重新整理" }).click();
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible();
  await expect(world.desktop.getByTestId("phone-received-photo-2")).toBeVisible();
  await expect(world.desktop.getByTestId("phone-received-photo-3")).toHaveCount(0);

  await closePhoneUploadWorld(page);
});
