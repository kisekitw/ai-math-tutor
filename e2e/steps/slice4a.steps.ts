import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { problemImage } from "../helpers";

const { When, Then } = createBdd();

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

function readTimerSeconds(text: string): number {
  const match = /本題\s+(\d{2}):(\d{2})/.exec(text);
  if (!match) {
    throw new Error(`timer text missing: ${text}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

Then("計算紙預設為 1 頁", async ({ page }) => {
  await expect(page.getByRole("button", { name: "第 1 頁計算紙" })).toBeVisible();
  await expect(page.getByRole("button", { name: "第 2 頁計算紙" })).toHaveCount(0);
});

When("學生在第 1 頁計算紙畫一筆", async ({ page }) => {
  await drawStroke(page);
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

When("學生點擊新增計算紙頁", async ({ page }) => {
  await page.getByRole("button", { name: "新增計算紙頁" }).click();
});

Then("目前計算紙是第 2 頁且為空白", async ({ page }) => {
  await expect(page.getByRole("button", { name: "第 2 頁計算紙" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await countDarkPixels(page)).toBeLessThan(20);
});

When("學生切換到第 1 頁計算紙", async ({ page }) => {
  await page.getByRole("button", { name: "第 1 頁計算紙" }).click();
});

Then("第 1 頁計算紙筆跡仍在", async ({ page }) => {
  await expect(page.getByRole("button", { name: "第 1 頁計算紙" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

When("學生連續新增計算紙直到 6 頁", async ({ page }) => {
  for (let pageNumber = 2; pageNumber <= 6; pageNumber += 1) {
    await page.getByRole("button", { name: "新增計算紙頁" }).click();
    await expect(
      page.getByRole("button", { name: `第 ${pageNumber} 頁計算紙` }),
    ).toBeVisible();
  }
});

Then("新增計算紙頁按鈕停用", async ({ page }) => {
  await expect(page.getByRole("button", { name: "新增計算紙頁" })).toBeDisabled();
});

Then("畫面顯示 {string}", async ({ page }, text: string) => {
  await expect(page.getByText(text)).toBeVisible();
});

Then("畫面開啟計算紙放大預覽對話框", async ({ page }) => {
  const dialog = page.getByTestId("scratchpad-zoom-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "放大檢視" })).toBeVisible();
  await expect(page.getByAltText("目前計算紙放大預覽")).toBeVisible();
});

Then("放大預覽對話框關閉並回到計算紙", async ({ page }) => {
  await expect(page.getByTestId("scratchpad-zoom-dialog")).toHaveCount(0);
  await expect(page.getByLabel("手寫計算紙")).toBeVisible();
});

Then("解題頁顯示本題計時且秒數會增加", async ({ page }) => {
  const timer = page.getByTestId("problem-timer");
  await expect(timer).toBeVisible();
  await expect(timer).toContainText("本題");
  const start = readTimerSeconds((await timer.textContent()) ?? "");
  await expect
    .poll(async () => readTimerSeconds((await timer.textContent()) ?? ""), {
      timeout: 5000,
    })
    .toBeGreaterThan(start);
});

When("學生重新整理後從學習中心重開此題", async ({ page }) => {
  const timer = page.getByTestId("problem-timer");
  await expect
    .poll(async () => readTimerSeconds((await timer.textContent()) ?? ""), {
      timeout: 5000,
    })
    .toBeGreaterThan(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "學習中心" })).toBeVisible();
  await page.getByRole("button", { name: /作業.*一元一次方程式.*解題中/ }).click();
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
});

Then("本題計時不會歸零", async ({ page }) => {
  const timer = page.getByTestId("problem-timer");
  await expect(timer).toBeVisible();
  await expect
    .poll(async () => readTimerSeconds((await timer.textContent()) ?? ""), {
      timeout: 5000,
    })
    .toBeGreaterThan(0);
});

When("學生在底部答案欄輸入 {string} 並送出批改", async ({ page }, answer: string) => {
  await page.getByLabel("輸入答案").fill(answer);
  await page.getByRole("button", { name: "送出算式給老師" }).click();
});

Then("收到老師回覆", async ({ page }) => {
  const tutorReply = page.locator("article").filter({ hasText: "？" }).last();
  await expect(tutorReply).toBeVisible();
  await expect(page.getByText("看到你的算式了")).toBeVisible();
});

When("學生上傳合法紙本算式圖片", async ({ page }) => {
  await page.getByTestId("work-photo-input").setInputFiles(problemImage);
});

Then("畫面顯示紙本算式預覽縮圖", async ({ page }) => {
  await expect(page.getByAltText("紙本算式預覽")).toBeVisible();
});

When("學生送出算式給老師", async ({ page }) => {
  await page.getByRole("button", { name: "送出算式給老師" }).click();
});

When("學生上傳非圖片檔作為紙本算式", async ({ page }) => {
  await page.getByTestId("work-photo-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
});

Then("畫面顯示繁體中文圖片格式錯誤", async ({ page }) => {
  await expect(page.getByText("只支援 JPG、PNG 或 WebP 圖片。")).toBeVisible();
});

When("學生未作答就點擊送出算式給老師", async ({ page }) => {
  const guideCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/tutor/guide")) {
      guideCalls.push(request.url());
    }
  });
  await page.getByRole("button", { name: "送出算式給老師" }).click();
  await page.waitForTimeout(500);
  expect(guideCalls).toEqual([]);
});

Then("畫面顯示明確的繁體中文提示", async ({ page }) => {
  await expect(
    page
      .getByRole("alert")
      .filter({
        hasText: "請先在計算紙寫下算式、輸入答案，或上傳紙本算式照片。",
      })
      .first(),
  ).toBeVisible();
});

Then("系統不呼叫家教引導 API", async ({ page }) => {
  await expect(page.getByText("看到你的算式了")).toHaveCount(0);
  await expect(page.getByText("老師正在看你的步驟…")).toHaveCount(0);
});
