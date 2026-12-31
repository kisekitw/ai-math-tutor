import { expect } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { importProblem } from "../helpers";
import { tryGetWorld } from "../support/phone-upload";

const { Given, When, Then } = createBdd();

Given("學生已匯入一元一次方程式題目", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await importProblem(page);
  await expect(page.locator(".topic-sticker")).toHaveText("一元一次方程式");
  await expect(page.getByText("解題中")).toBeVisible();
});

When("學生請求提示", async ({ page }) => {
  await page.getByRole("button", { name: "給我提示" }).click();
});

When("學生輸入離題聊天 {string}", async ({ page }, message: string) => {
  await page.getByLabel("想問老師的話").fill(message);
  await page.getByRole("button", { name: "送出", exact: true }).click();
});

When("學生點擊 {string}", async ({ page }, label: string) => {
  const world = tryGetWorld(page);
  const target = world?.desktop ?? page;
  await expect(target.getByRole("button", { name: label })).toBeVisible();
  await target.getByRole("button", { name: label }).click();
});

Then("老師回覆引導問題", async ({ page }) => {
  const tutorReply = page.locator("article").filter({ hasText: "？" }).last();
  await expect(tutorReply).toBeVisible();
  await expect(tutorReply).toContainText("？");
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();
});

Then("畫面不出現最終答案 {string}", async ({ page }, answer: string) => {
  await expect(page.getByText(answer)).toHaveCount(0);
});

Then("老師溫和拒絕閒聊並拉回目前題目", async ({ page }) => {
  await expect(page.getByText("這題先專心算數學")).toBeVisible();
  await expect(
    page.getByText("回到 2x + 3 = 11，左邊多出來的 +3 要怎麼處理？"),
  ).toBeVisible();
  await expect(page.getByText("x = 4")).toHaveCount(0);
});

Then("狀態維持 {string}", async ({ page }, status: string) => {
  await expect(page.getByText(status)).toBeVisible();
});

Then("老師提供完整步驟與最終答案 {string}", async ({ page }, answer: string) => {
  await expect(page.getByText("2x = 8")).toBeVisible();
  await expect(page.getByText(answer)).toBeVisible();
});

Then("題目標記為 {string}", async ({ page }, status: string) => {
  await expect(page.getByText(status)).toBeVisible();
  await expect(page.getByText("解題中")).toHaveCount(0);
});
