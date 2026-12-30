import path from "node:path";
import { expect, test } from "@playwright/test";

const problemImage = path.join(__dirname, "fixtures", "problem.png");

test("student imports a problem, writes steps, and gets Socratic guidance", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await page.getByTestId("problem-file-input").setInputFiles(problemImage);

  await expect(page.getByText("一元一次方程式")).toBeVisible();
  await expect(page.getByText("解題中")).toBeVisible();
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
  await expect(page.getByTestId("problem-preview")).toBeVisible();

  const canvas = page.getByLabel("手寫計算紙");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 90, { steps: 12 });
  await page.mouse.move(box.x + 260, box.y + 50, { steps: 12 });
  await page.mouse.up();

  await page.getByRole("button", { name: "送出算式給老師" }).click();

  const tutorReply = page.locator("article").filter({ hasText: "看到你的算式了" });
  await expect(tutorReply).toBeVisible();
  await expect(tutorReply).toContainText("？");
  await expect(tutorReply).not.toContainText("下一步：");
  await expect(page.getByText("x = 4")).toHaveCount(0);
  await expect(page.getByText("答案是")).toHaveCount(0);
  await expect(page.getByText("解題中")).toBeVisible();

  await page.getByRole("button", { name: "給我提示" }).click();
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();
  await expect(page.getByText("解題中")).toBeVisible();
  await expect(page.getByText("答對")).toHaveCount(0);

  await page.getByRole("button", { name: "舉個例子" }).click();
  await expect(page.getByText("先看一題像的")).toBeVisible();
  await expect(page.getByText("下一步：")).toHaveCount(0);

  await page.getByLabel("想問老師的話").fill("兩邊先減 3，得到 2x = 8。");
  await page.getByRole("button", { name: "送出", exact: true }).click();

  await expect(page.getByText("答對")).toBeVisible();
  await expect(page.getByText("解題中")).toHaveCount(0);
});

test("giving up shows the worked solution and marks the problem stuck", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("problem-file-input").setInputFiles(problemImage);
  await expect(page.getByText("解題中")).toBeVisible();

  await page.getByRole("button", { name: "給我提示" }).click();
  await expect(page.getByText("左邊現在是 2x + 3。")).toBeVisible();
  await expect(page.getByText("x = 4")).toHaveCount(0);

  await page.getByRole("button", { name: "舉個例子" }).click();
  await expect(page.getByText("先看一題像的")).toBeVisible();
  await expect(page.getByText("x = 4")).toHaveCount(0);

  await page.getByRole("button", { name: "這題不想了" }).click();
  await expect(page.getByText("x = 4")).toBeVisible();
  await expect(page.getByText("2x = 8")).toBeVisible();
  await expect(page.getByText("觀念卡關")).toBeVisible();
  await expect(page.getByText("解題中")).toHaveCount(0);
  await expect(page.getByText("學生表示")).toHaveCount(0);
});
