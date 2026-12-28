import { expect, test } from "@playwright/test";

test("zh-TW landing page renders without console or page errors", async ({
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
    page.getByText("用提問陪你一步步想清楚數學題，而不是直接給出答案。"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "學習工作區" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "工作區尚未開放。之後會在這裡加入拍照匯入題目、手寫演算與逐步引導。",
    ),
  ).toBeVisible();

  await page.screenshot({
    path: "test-results/landing-page.png",
    fullPage: true,
  });

  expect(errors).toEqual([]);
});
