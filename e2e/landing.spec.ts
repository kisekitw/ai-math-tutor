import { expect, test } from "@playwright/test";

test("zh-TW empty workspace renders without console or page errors", async ({
  page,
}) => {
  const errors: string[] = [];

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
  await expect(
    page.getByRole("heading", { level: 1, name: "AI 數學家教" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "拍下或上傳數學題" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "拍照", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "選擇圖片" })).toBeVisible();
  await expect(page.getByRole("button", { name: "用手機拍照" })).toBeVisible();

  expect(errors).toEqual([]);
});
