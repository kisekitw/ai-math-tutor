import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import path from "node:path";

export const worksheetPhoto = path.join(
  __dirname,
  "..",
  "fixtures",
  "elementary-worksheet.jpg",
);
export const problemPhoto = path.join(__dirname, "..", "fixtures", "problem.png");

export type PhoneUploadWorld = {
  desktopContext: BrowserContext;
  phoneContext: BrowserContext;
  desktop: Page;
  phone: Page;
  shortCode: string;
  uploadUrl: string;
};

const worlds = new WeakMap<Page, PhoneUploadWorld>();

export function tryGetWorld(page: Page): PhoneUploadWorld | undefined {
  return worlds.get(page);
}

export function getWorld(page: Page): PhoneUploadWorld {
  const world = tryGetWorld(page);
  if (!world) {
    throw new Error("phone upload world is missing");
  }
  return world;
}

export async function openPhoneUploadWorld(
  browser: Browser,
  page: Page,
): Promise<PhoneUploadWorld> {
  const existing = worlds.get(page);
  if (existing) {
    return existing;
  }

  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const phoneContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const world: PhoneUploadWorld = {
    desktopContext,
    phoneContext,
    desktop: await desktopContext.newPage(),
    phone: await phoneContext.newPage(),
    shortCode: "",
    uploadUrl: "",
  };
  worlds.set(page, world);
  return world;
}

export async function closePhoneUploadWorld(page: Page): Promise<void> {
  const world = worlds.get(page);
  if (!world) {
    return;
  }
  worlds.delete(page);
  await world.desktopContext.close();
  await world.phoneContext.close();
}

export async function openBlankDesktopImport(world: PhoneUploadWorld) {
  await world.desktop.goto("/");
  await expect(
    world.desktop.getByRole("heading", { name: "拍下或上傳數學題" }),
  ).toBeVisible();
}

export async function openQrDialog(world: PhoneUploadWorld) {
  await expect(
    world.desktop.getByRole("button", { name: "用手機拍照" }),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "用手機拍照" }).click();
  await expect(world.desktop.getByTestId("phone-upload-qr")).toBeVisible();
  const shortCode = (
    await world.desktop.getByTestId("phone-upload-short-code").innerText()
  ).trim();
  expect(shortCode).toMatch(/^[A-Z0-9]{6}$/);
  const uploadUrl = await world.desktop
    .getByTestId("phone-upload-qr")
    .getAttribute("data-upload-url");
  expect(uploadUrl).toBeTruthy();
  world.shortCode = shortCode;
  world.uploadUrl = uploadUrl ?? "";
}

export async function openPhoneUploadPageFromQr(world: PhoneUploadWorld) {
  expect(world.uploadUrl.length).toBeGreaterThan(0);
  await world.phone.goto(world.uploadUrl);
}

export async function openPhoneUploadPageFromShortCode(
  world: PhoneUploadWorld,
  shortCode = world.shortCode,
) {
  await world.phone.goto("/phone-upload");
  await expect(world.phone.getByLabel("輸入短碼")).toBeVisible();
  await world.phone.getByLabel("輸入短碼").fill(shortCode);
  await world.phone.getByRole("button", { name: "開啟上傳頁" }).click();
}

export async function reopenOriginalPhoneUploadPage(world: PhoneUploadWorld) {
  expect(world.uploadUrl.length).toBeGreaterThan(0);
  await world.phone.goto(world.uploadUrl);
}

export async function sendPhoneFiles(
  world: PhoneUploadWorld,
  inputTestId: "phone-camera-input" | "phone-album-input",
  files: string | string[] | { name: string; mimeType: string; buffer: Buffer },
) {
  const input = world.phone.getByTestId(inputTestId);
  await expect(input).toBeVisible();
  await input.setInputFiles(files);
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
}

export async function expectPhoneSentMessage(world: PhoneUploadWorld) {
  await expect(
    world.phone.getByText("已傳到電腦 ✓，請回電腦按 🔄 重新整理"),
  ).toBeVisible();
}

export async function expectReceivedPhotoCount(
  world: PhoneUploadWorld,
  count: number,
) {
  for (let index = 1; index <= count; index += 1) {
    await expect(
      world.desktop.getByTestId(`phone-received-photo-${index}`),
    ).toBeVisible();
  }
  await expect(
    world.desktop.getByTestId(`phone-received-photo-${count + 1}`),
  ).toHaveCount(0);
}
