import { expect, test, type Page } from "@playwright/test";
import { importProblem } from "./helpers";

async function openPhoneFullscreen(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await importProblem(page);
  await page.getByRole("button", { name: "全螢幕" }).click();
  await expect(page.getByRole("button", { name: "📄 題目" })).toBeVisible();
}

async function fabProblemWordLineCount(page: Page) {
  return page.getByRole("button", { name: "📄 題目" }).evaluate((node) => {
    const word = Array.from(node.querySelectorAll("span")).find(
      (span) => (span.textContent || "").trim() === "題目",
    );
    const target = word ?? node;
    const range = document.createRange();
    range.selectNodeContents(target);
    const ys = new Set(
      Array.from(range.getClientRects()).map((rect) => Math.round(rect.y)),
    );
    return ys.size;
  });
}

test("phone problem button label stays on one line", async ({ page }) => {
  await openPhoneFullscreen(page);
  const fab = page.getByRole("button", { name: "📄 題目" });
  const box = await fab.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(await fabProblemWordLineCount(page)).toBe(1);
  await expect(fab.getByText("題目", { exact: true })).toBeVisible();
});

test("phone fullscreen keeps the overflow button on screen after a second page", async ({
  page,
}) => {
  await openPhoneFullscreen(page);
  await page.getByRole("button", { name: "⋯" }).click();
  await page.getByRole("menuitem", { name: "新增計算紙頁" }).click();
  await expect(page.getByRole("button", { name: "第 2 頁計算紙" })).toBeVisible();
  const overflow = page.getByRole("button", { name: "⋯" });
  await expect(overflow).toBeVisible();
  const box = await overflow.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
  await overflow.click();
  await expect(page.getByRole("menuitem", { name: "清除" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "適合畫面" })).toBeVisible();
});

test("pinch on the open problem card does not browser-zoom the page", async ({
  page,
}) => {
  await openPhoneFullscreen(page);
  await page.getByRole("button", { name: "📄 題目" }).click();
  const card = page.getByTestId("fullscreen-problem-card");
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  if (!box) {
    throw new Error("problem card missing");
  }
  const session = await page.context().newCDPSession(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: cx - 30, y: cy, id: 1 },
      { x: cx + 30, y: cy, id: 2 },
    ],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: cx - 80, y: cy, id: 1 },
      { x: cx + 80, y: cy, id: 2 },
    ],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  const scale = await page.evaluate(() => window.visualViewport?.scale ?? 1);
  expect(scale).toBe(1);
  await expect(card).toBeVisible();
});

test("peek hold stays open when a second finger lifts", async ({ page }) => {
  await openPhoneFullscreen(page);
  const fab = page.getByRole("button", { name: "📄 題目" });
  const fabBox = await fab.boundingBox();
  const canvasBox = await page.getByLabel("手寫計算紙").boundingBox();
  expect(fabBox).not.toBeNull();
  expect(canvasBox).not.toBeNull();
  if (!fabBox || !canvasBox) {
    throw new Error("peek targets missing");
  }
  const session = await page.context().newCDPSession(page);
  const hold = {
    x: fabBox.x + fabBox.width / 2,
    y: fabBox.y + fabBox.height / 2,
    id: 1,
  };
  const second = { x: canvasBox.x + 80, y: canvasBox.y + 180, id: 2 };
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [hold],
  });
  await page.waitForTimeout(500);
  await expect(page.getByTestId("fullscreen-problem-card")).toBeVisible();
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [hold, second],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [second],
  });
  await expect(page.getByTestId("fullscreen-problem-card")).toBeVisible();
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [hold],
  });
  await expect(page.getByTestId("fullscreen-problem-card")).toHaveCount(0);
});
