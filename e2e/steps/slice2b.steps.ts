import { expect } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import {
  closePhoneUploadWorld,
  getWorld,
  openBlankDesktopImport,
  openPhoneUploadPageFromQr,
  openPhoneUploadPageFromShortCode,
  openPhoneUploadWorld,
  openQrDialog,
  problemPhoto,
  worksheetPhoto,
} from "../support/phone-upload";

const { After, Given, When, Then } = createBdd();

After(async ({ page }) => {
  await closePhoneUploadWorld(page);
});

Given("學生在電腦開啟空白匯入頁", async ({ browser, page }) => {
  const world = await openPhoneUploadWorld(browser, page);
  await openBlankDesktopImport(world);
});

Given("電腦已開啟手機拍照 QR 對話框", async ({ browser, page }) => {
  const world = await openPhoneUploadWorld(browser, page);
  await openBlankDesktopImport(world);
  await openQrDialog(world);
});

Given("學生在手機開啟短碼輸入頁", async ({ browser, page }) => {
  const world = await openPhoneUploadWorld(browser, page);
  await world.phone.goto("/phone-upload");
  await expect(world.phone.getByLabel("輸入短碼")).toBeVisible();
});

Given("這個手機上傳工作階段已過期", async ({ page }) => {
  const world = getWorld(page);
  const token = world.uploadUrl.split("/").filter(Boolean).at(-1) ?? "";
  expect(token.length).toBeGreaterThan(8);
  const response = await world.desktop.request.post(
    "/api/phone-upload/test/expire",
    { data: { token } },
  );
  expect(response.ok()).toBeTruthy();
});

When("手機掃描 QR 碼開啟上傳頁", async ({ page }) => {
  const world = getWorld(page);
  await openPhoneUploadPageFromQr(world);
});

When("手機以畫面上的短碼開啟上傳頁", async ({ page }) => {
  const world = getWorld(page);
  await openPhoneUploadPageFromShortCode(world);
});

When("手機輸入錯誤短碼 {string}", async ({ page }, shortCode: string) => {
  const world = getWorld(page);
  await world.phone.getByLabel("輸入短碼").fill(shortCode);
  await world.phone.getByRole("button", { name: "開啟上傳頁" }).click();
});

When("手機選擇合法題目照片並送出", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.getByTestId("phone-photo-input")).toBeVisible();
  await world.phone.getByTestId("phone-photo-input").setInputFiles(worksheetPhoto);
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
});

When("手機再上傳第二張合法題目照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.getByTestId("phone-photo-input")).toBeVisible();
  await world.phone.getByTestId("phone-photo-input").setInputFiles(problemPhoto);
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
  await expect(world.phone.getByText("已傳到電腦 ✓")).toBeVisible();
});

When("手機選擇非圖片檔並送出", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.getByTestId("phone-photo-input")).toBeVisible();
  await world.phone.getByTestId("phone-photo-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not-an-image"),
  });
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
});

When("手機選擇超過 10MB 的圖片並送出", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.getByTestId("phone-photo-input")).toBeVisible();
  await world.phone.getByTestId("phone-photo-input").setInputFiles({
    name: "huge.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 1),
  });
  await world.phone.getByRole("button", { name: "傳到電腦" }).click();
});

When("學生在電腦選擇這張收到的照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible();
  await world.desktop.getByTestId("phone-received-photo-1").click();
});

When("學生在電腦選擇第 2 張收到的照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-received-photo-2")).toBeVisible();
  await world.desktop.getByTestId("phone-received-photo-2").click();
});

When("學生在電腦點擊 {string}", async ({ page }, label: string) => {
  const world = getWorld(page);
  await expect(world.desktop.getByRole("button", { name: label })).toBeVisible();
  await world.desktop.getByRole("button", { name: label }).click();
});

Then("畫面顯示手機上傳 QR 碼", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-upload-qr")).toBeVisible();
});

Then("畫面顯示 6 碼短碼", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-upload-short-code")).toHaveText(
    /^[A-Z0-9]{6}$/,
  );
});

Then("畫面顯示這個工作階段 10 分鐘內有效", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByText("10 分鐘內有效")).toBeVisible();
});

Then("手機上傳頁可以開啟相機或從相簿選圖", async ({ page }) => {
  const world = getWorld(page);
  const input = world.phone.getByTestId("phone-photo-input");
  await expect(input).toBeVisible();
  await expect(input).toHaveAttribute("accept", /image\/\*/);
  await expect(input).toHaveAttribute("capture", "environment");
});

Then("手機畫面顯示 {string}", async ({ page }, text: string) => {
  const world = getWorld(page);
  await expect(world.phone.getByText(text)).toBeVisible();
});

Then("電腦在幾秒內自動出現這張照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible({
    timeout: 8_000,
  });
});

Then("電腦進入框選這一題流程", async ({ page }) => {
  const world = getWorld(page);
  await expect(
    world.desktop.getByRole("heading", { name: "框選這一題" }),
  ).toBeVisible();
});

Then("電腦依序顯示 2 張收到的照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible({
    timeout: 8_000,
  });
  await expect(world.desktop.getByTestId("phone-received-photo-2")).toBeVisible({
    timeout: 8_000,
  });
});

Then("手機畫面顯示找不到這個短碼的繁體中文訊息", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.locator('p[role="alert"]')).toContainText(
    "找不到這個短碼",
  );
});

Then("手機畫面顯示只支援圖片的繁體中文訊息", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.locator('p[role="alert"]')).toContainText("只支援圖片");
});

Then("手機畫面顯示圖片不可超過 10MB 的繁體中文訊息", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.locator('p[role="alert"]')).toContainText(
    "圖片不可超過 10MB",
  );
});

Then("手機畫面顯示工作階段已過期的繁體中文訊息", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.phone.locator('p[role="alert"]')).toContainText("已過期");
});

Then("畫面顯示新的手機上傳 QR 碼", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-upload-qr")).toBeVisible();
});

Then("畫面顯示新的 6 碼短碼", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("phone-upload-short-code")).not.toHaveText(
    world.shortCode,
  );
  await expect(world.desktop.getByTestId("phone-upload-short-code")).toHaveText(
    /^[A-Z0-9]{6}$/,
  );
});
