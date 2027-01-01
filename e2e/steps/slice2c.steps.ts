import { expect } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import {
  examPageFile,
  imageContainsMarker,
  MARKER,
  MISSING_FIGURE_MARK,
  Q35_TEXT,
  Q38_LEFT_TEXT,
  Q38_RIGHT_TEXT,
} from "../support/exam-pages";
import { problemPhoto } from "../support/phone-upload";
import {
  expectPhoneSentMessage,
  getWorld,
  openBlankDesktopImport,
  openPhoneUploadPageFromQr,
  openPhoneUploadWorld,
  openQrDialog,
  sendPhoneFiles,
} from "../support/phone-upload";

const { Given, When, Then } = createBdd();

async function uploadExamPages(
  page: import("@playwright/test").Page,
  kinds: Array<"page4" | "page5">,
) {
  const world = getWorld(page);
  for (const kind of kinds) {
    const filePath = await examPageFile(world.phone, kind);
    await sendPhoneFiles(world, "phone-camera-input", filePath);
    await expectPhoneSentMessage(world);
  }
}

async function receiveExamBatch(
  page: import("@playwright/test").Page,
  kinds: Array<"page4" | "page5">,
) {
  const world = await openPhoneUploadWorld(
    page.context().browser()!,
    page,
  );
  await openBlankDesktopImport(world);
  await openQrDialog(world);
  await openPhoneUploadPageFromQr(world);
  await uploadExamPages(page, kinds);
  await world.desktop.getByRole("button", { name: "🔄 重新整理" }).click();
  await expect(world.desktop.getByTestId("phone-received-photo-1")).toBeVisible();
}

function splitProblem(page: import("@playwright/test").Page, number: number) {
  return getWorld(page).desktop.getByTestId(`split-problem-${number}`);
}

function splitProblemImage(
  page: import("@playwright/test").Page,
  number: number,
) {
  return getWorld(page).desktop.getByTestId(`split-problem-image-${number}`);
}

When("手機上傳第 5 頁再上傳第 4 頁考卷照片", async ({ page }) => {
  await uploadExamPages(page, ["page5", "page4"]);
});

When("手機只上傳第 4 頁考卷照片", async ({ page }) => {
  await uploadExamPages(page, ["page4"]);
});

When("手機再上傳第 5 頁考卷照片", async ({ page }) => {
  await uploadExamPages(page, ["page5"]);
});

Given("電腦已收到先傳第 5 頁再傳第 4 頁的考卷照片", async ({ page }) => {
  await receiveExamBatch(page, ["page5", "page4"]);
});

Given("電腦已自動拆出這批考卷的單題", async ({ page }) => {
  await receiveExamBatch(page, ["page5", "page4"]);
  const world = getWorld(page);
  await expect(
    world.desktop.getByRole("button", { name: "全部自動拆成單題" }),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "全部自動拆成單題" }).click();
  await expect(world.desktop.getByTestId("split-problem-list")).toBeVisible();
});

Given("電腦已只收到第 4 頁考卷照片並完成自動拆題", async ({ page }) => {
  await receiveExamBatch(page, ["page4"]);
  const world = getWorld(page);
  await expect(
    world.desktop.getByRole("button", { name: "全部自動拆成單題" }),
  ).toBeVisible();
  await world.desktop.getByRole("button", { name: "全部自動拆成單題" }).click();
  await expect(world.desktop.getByTestId("split-problem-list")).toBeVisible();
});

Then("畫面依題號列出拆好的單題", async ({ page }) => {
  const world = getWorld(page);
  const list = world.desktop.getByTestId("split-problem-list");
  await expect(list).toBeVisible();
  const numbers = await list.locator("[data-question-number]").evaluateAll((nodes) =>
    nodes.map((node) => Number(node.getAttribute("data-question-number"))),
  );
  expect(numbers.length).toBeGreaterThan(1);
  expect(numbers).toEqual([...numbers].sort((left, right) => left - right));
});

Then("列出的題目包含第 {int} 題", async ({ page }, number: number) => {
  await expect(splitProblem(page, number)).toBeVisible();
});

Then("第 {int} 題是一題而不是兩題", async ({ page }, number: number) => {
  await expect(splitProblem(page, number)).toHaveCount(1);
});

Then("第 35 題圖片包含 {string}", async ({ page }, text: string) => {
  const image = splitProblemImage(page, 35);
  await expect(image).toBeVisible();
  await expect(splitProblem(page, 35)).toContainText(text);
  expect(text).toBe(Q35_TEXT);
  expect(await imageContainsMarker(getWorld(page).desktop, image, MARKER.q35Text)).toBe(
    true,
  );
});

Then("第 35 題圖片包含第 5 頁上方沒有題號的圖", async ({ page }) => {
  const image = splitProblemImage(page, 35);
  await expect(image).toBeVisible();
  expect(
    await imageContainsMarker(getWorld(page).desktop, image, MARKER.q35Figure),
  ).toBe(true);
});

Then("第 38 題圖片包含 {string}", async ({ page }, text: string) => {
  const image = splitProblemImage(page, 38);
  await expect(image).toBeVisible();
  await expect(splitProblem(page, 38)).toContainText(text);
  expect([Q38_LEFT_TEXT, Q38_RIGHT_TEXT]).toContain(text);
  const marker = text === Q38_RIGHT_TEXT ? MARKER.q38Right : MARKER.q38Left;
  expect(await imageContainsMarker(getWorld(page).desktop, image, marker)).toBe(true);
});

Then("第 38 題圖片不包含第 39 題", async ({ page }) => {
  const image = splitProblemImage(page, 38);
  await expect(image).toBeVisible();
  expect(
    await imageContainsMarker(getWorld(page).desktop, image, MARKER.q39),
  ).toBe(false);
});

When("學生選擇第 {int} 題開始", async ({ page }, number: number) => {
  const world = getWorld(page);
  const start = world.desktop
    .getByTestId(`split-problem-${number}`)
    .getByRole("button", { name: "開始這一題" });
  await expect(start).toBeVisible();
  await start.click();
});

Then("電腦進入第 {int} 題的解題畫面", async ({ page }, number: number) => {
  const world = getWorld(page);
  await expect(world.desktop.getByRole("button", { name: "展開題目" })).toBeVisible();
  await expect(world.desktop.getByTestId("active-question-number")).toHaveText(
    String(number),
  );
});

Then("畫面只使用第 {int} 題", async ({ page }, number: number) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("active-question-number")).toHaveText(
    String(number),
  );
});

Then("畫面不使用第 {int} 題", async ({ page }, number: number) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("active-question-number")).not.toHaveText(
    String(number),
  );
});

When("學生對列出的其中一題點擊 {string}", async ({ page }, label: string) => {
  const world = getWorld(page);
  const list = world.desktop.getByTestId("split-problem-list");
  await expect(list).toBeVisible();
  const before = await list.locator("[data-question-number]").count();
  world.desktop.once("dialog", () => undefined);
  const action = list.getByRole("button", { name: label }).nth(label === "合併上一題" ? 1 : 0);
  await expect(action).toBeVisible();
  await action.click();
  (world as { splitCountBefore?: number }).splitCountBefore = before;
});

Then("那一題併入上一題", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("split-problem-list")).toBeVisible();
  await expect(world.desktop.getByText("已合併上一題")).toBeVisible();
});

Then("列表少一題", async ({ page }) => {
  const world = getWorld(page) as ReturnType<typeof getWorld> & {
    splitCountBefore?: number;
  };
  const after = await world.desktop
    .getByTestId("split-problem-list")
    .locator("[data-question-number]")
    .count();
  expect(world.splitCountBefore).toBeGreaterThan(0);
  expect(after).toBe((world.splitCountBefore ?? 0) - 1);
});

Then("那一題拆成兩題", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByText("已拆開")).toBeVisible();
});

Then("列表多一題", async ({ page }) => {
  const world = getWorld(page) as ReturnType<typeof getWorld> & {
    splitCountBefore?: number;
  };
  const after = await world.desktop
    .getByTestId("split-problem-list")
    .locator("[data-question-number]")
    .count();
  expect(world.splitCountBefore).toBeGreaterThan(0);
  expect(after).toBe((world.splitCountBefore ?? 0) + 1);
});

Then("框選畫面可以切換這批收到的全部照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("crop-photo-switcher")).toBeVisible();
  await expect(world.desktop.getByTestId("crop-photo-1")).toBeVisible();
  await expect(world.desktop.getByTestId("crop-photo-2")).toBeVisible();
});

When("學生在框選畫面改選另一張照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("crop-photo-2")).toBeVisible();
  await world.desktop.getByTestId("crop-photo-2").click();
});

Then("電腦仍停留在框選這一題流程", async ({ page }) => {
  const world = getWorld(page);
  await expect(
    world.desktop.getByRole("heading", { name: "框選這一題" }),
  ).toBeVisible();
});

Then("這批其他照片沒有被刪除", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("crop-photo-1")).toBeVisible();
  await expect(world.desktop.getByTestId("crop-photo-2")).toBeVisible();
});

Then("手機仍可繼續上傳同一工作階段的照片", async ({ page }) => {
  const world = getWorld(page);
  await world.phone.reload();
  await expect(world.phone.getByTestId("phone-camera-input")).toBeVisible();
  await expect(world.phone.locator('p[role="alert"]')).toHaveCount(0);
});

When("學生框選第一塊區域", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("image-cropper")).toBeVisible();
  await world.desktop.getByTestId("crop-handle-se").dragTo(
    world.desktop.getByTestId("image-cropper"),
    { targetPosition: { x: 180, y: 220 } },
  );
});

When("學生框選第二塊區域", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("image-cropper")).toBeVisible();
  await world.desktop.getByTestId("crop-handle-nw").dragTo(
    world.desktop.getByTestId("image-cropper"),
    { targetPosition: { x: 80, y: 80 } },
  );
});

Then("兩塊區域依序上下接成一題", async ({ page }) => {
  const world = getWorld(page);
  await world.desktop.getByRole("button", { name: "展開題目" }).click();
  const image = world.desktop.getByTestId("problem-image");
  await expect(image).toBeVisible();
  const ratio = await image.evaluate((node) => {
    const imageElement = node as HTMLImageElement;
    return imageElement.naturalHeight / Math.max(imageElement.naturalWidth, 1);
  });
  expect(ratio).toBeGreaterThan(1.1);
  await world.desktop.getByRole("button", { name: "收合題目" }).click();
});

Then("電腦進入這一題的解題畫面", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByRole("button", { name: "展開題目" })).toBeVisible();
});

Then("第 35 題標示 {string}", async ({ page }, mark: string) => {
  await expect(splitProblem(page, 35)).toContainText(mark);
  expect(mark).toBe(MISSING_FIGURE_MARK);
});

Then("畫面仍顯示 {string}", async ({ page }, text: string) => {
  const world = getWorld(page);
  await expect(world.desktop.getByText(text)).toBeVisible();
});

Then("第 35 題沒有被當成完整題目", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("incomplete-problem-mark")).toHaveText(
    MISSING_FIGURE_MARK,
  );
});

Then("系統重拆這批全部照片", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByTestId("split-problem-list")).toBeVisible();
  await expect(world.desktop.getByTestId("split-problem-38")).toBeVisible();
  await expect(world.desktop.getByTestId("split-problem-39")).toBeVisible();
});

Given("學生已開始第 35 題", async ({ page }) => {
  const world = getWorld(page);
  const start = world.desktop
    .getByTestId("split-problem-35")
    .getByRole("button", { name: "開始這一題" });
  await expect(start).toBeVisible();
  await start.click();
  await expect(world.desktop.getByRole("button", { name: "展開題目" })).toBeVisible();
});

Given("學生已在第 35 題寫下作答", async ({ page }) => {
  const world = getWorld(page);
  await world.desktop.getByLabel("輸入答案").fill("先看圖再算周長");
  await world.desktop.getByRole("button", { name: "送出算式給老師" }).click();
  await expect(world.desktop.getByText("先看圖再算周長")).toBeVisible();
});

Then("第 35 題的作答進度仍在", async ({ page }) => {
  const world = getWorld(page);
  await expect(world.desktop.getByText("先看圖再算周長")).toBeVisible();
});

Then("第 35 題圖片補上第 5 頁上方沒有題號的圖", async ({ page }) => {
  const world = getWorld(page);
  await world.desktop.getByRole("button", { name: "展開題目" }).click();
  const image = world.desktop.getByTestId("problem-image");
  await expect(image).toBeVisible();
  expect(
    await imageContainsMarker(world.desktop, image, MARKER.q35Figure),
  ).toBe(true);
});

Then("第 35 題不再標示 {string}", async ({ page }, mark: string) => {
  const world = getWorld(page);
  await expect(world.desktop.getByText(mark)).toHaveCount(0);
});

When("學生上傳只含一題的圖片", async ({ page }) => {
  const world = getWorld(page);
  await world.desktop.getByTestId("problem-file-input").setInputFiles(problemPhoto);
});

Then("畫面不顯示 {string} 按鈕", async ({ page }, label: string) => {
  const world = getWorld(page);
  await expect(world.desktop.getByRole("button", { name: label })).toHaveCount(0);
});
