import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";

const { Given, When, Then } = createBdd();

type CanvasView = {
  scale: number;
  offsetX: number;
  offsetY: number;
};

type Box = { x: number; y: number; width: number; height: number };

const canvasBoxBaseline = new WeakMap<Page, Box>();
const viewAndInkBaseline = new WeakMap<Page, CanvasView & { strokes: number }>();

async function canvasBox(page: Page): Promise<Box> {
  const canvas = page.getByLabel("手寫計算紙");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  return box;
}

async function readCanvasView(page: Page): Promise<CanvasView> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas[aria-label="手寫計算紙"]');
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error("canvas missing");
    }
    return {
      scale: Number(canvas.dataset.scale ?? "0"),
      offsetX: Number(canvas.dataset.offsetX ?? "0"),
      offsetY: Number(canvas.dataset.offsetY ?? "0"),
    };
  });
}

async function countStrokes(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas[aria-label="手寫計算紙"]');
    if (!(canvas instanceof HTMLCanvasElement)) {
      return 0;
    }
    return Number(canvas.dataset.strokeCount ?? "0");
  });
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
    };
  });
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
}

async function assertTapTargets(page: Page) {
  const tooSmall = await page.evaluate(() => {
    const nodes = Array.from(
      document.querySelectorAll("button, a, input, textarea, [role='button']"),
    );
    return nodes
      .filter((node) => {
        const style = window.getComputedStyle(node);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          (node instanceof HTMLInputElement && node.type === "file")
        ) {
          return false;
        }
        const rect = node.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return false;
        }
        return rect.width < 44 || rect.height < 44;
      })
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return `${node.tagName}:${(node.getAttribute("aria-label") || node.textContent || "").trim()} ${Math.round(rect.width)}x${Math.round(rect.height)}`;
      });
  });
  expect(tooSmall).toEqual([]);
}

Given("學生使用 1280x800 桌機螢幕", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
});

When("學生記錄計算紙畫面位置", async ({ page }) => {
  canvasBoxBaseline.set(page, await canvasBox(page));
});

When("學生記錄計算紙視角與筆跡", async ({ page }) => {
  viewAndInkBaseline.set(page, {
    ...(await readCanvasView(page)),
    strokes: await countStrokes(page),
  });
});

When("學生按住 {string}", async ({ page }, label: string) => {
  const button = page.getByRole("button", { name: label });
  const box = await button.boundingBox();
  if (!box) {
    throw new Error(`${label} has no bounding box`);
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(500);
});

When("學生放開 {string}", async ({ page }, label: string) => {
  const button = page.getByRole("button", { name: label });
  await expect(button).toBeVisible();
  await page.mouse.up();
});

When("學生點擊題目卡外側", async ({ page }) => {
  const backdrop = page.getByRole("button", { name: "關閉題目卡" });
  const box = await backdrop.boundingBox();
  if (!box) {
    throw new Error("problem card backdrop missing");
  }
  await backdrop.click({
    position: { x: 16, y: Math.max(16, box.height - 16) },
  });
});

When("學生再次點擊 {string}", async ({ page }, label: string) => {
  await page.getByRole("button", { name: label }).click();
});

When("學生在題目卡上觸碰並拖曳", async ({ page }) => {
  const card = page.getByTestId("fullscreen-problem-card");
  const box = await card.boundingBox();
  if (!box) {
    throw new Error("problem card missing");
  }
  const before = await countStrokes(page);
  viewAndInkBaseline.set(page, {
    ...(await readCanvasView(page)),
    strokes: before,
  });
  await page.mouse.move(box.x + 24, box.y + 24);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 72, { steps: 8 });
  await page.mouse.up();
});

Then("全螢幕工具列沒有題目縮圖", async ({ page }) => {
  await expect(page.getByRole("button", { name: "題目縮圖" })).toHaveCount(0);
});

Then("全螢幕計算紙右下角顯示圓形浮動按鈕 {string}", async ({ page }, label: string) => {
  const button = page.getByRole("button", { name: label });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  const canvas = await canvasBox(page);
  expect(box).not.toBeNull();
  if (!box) {
    throw new Error("floating problem button missing");
  }
  expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(2);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeGreaterThan(canvas.x + canvas.width * 0.7);
  expect(box.y + box.height).toBeGreaterThan(canvas.y + canvas.height * 0.7);
  const radius = await button.evaluate((node) => getComputedStyle(node).borderRadius);
  expect(radius === "9999px" || radius.includes("50%") || Number.parseFloat(radius) >= box.width / 2 - 1).toBe(
    true,
  );
});

Then("畫面沒有水平溢出", async ({ page }) => {
  await assertNoHorizontalOverflow(page);
});

Then("可點擊控制項都不小於 44 像素", async ({ page }) => {
  await assertTapTargets(page);
});

Then("全螢幕畫面左上角顯示題目縮圖", async ({ page }) => {
  const thumb = page.getByRole("button", { name: "題目縮圖" });
  await expect(thumb).toBeVisible();
  const box = await thumb.boundingBox();
  const pane = await page.getByTestId("scratchpad-pane").boundingBox();
  expect(box).not.toBeNull();
  expect(pane).not.toBeNull();
  if (!box || !pane) {
    throw new Error("thumbnail or pane missing");
  }
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeLessThanOrEqual(80);
  expect(box.x).toBeLessThan(pane.x + 48);
  expect(box.y).toBeLessThan(pane.y + 80);
});

Then("全螢幕計算紙沒有浮動按鈕 {string}", async ({ page }, label: string) => {
  await expect(page.getByRole("button", { name: label })).toHaveCount(0);
});

Then("桌機全螢幕工具列仍顯示清除與適合畫面", async ({ page }) => {
  await expect(page.getByRole("button", { name: "清除" })).toBeVisible();
  await expect(page.getByRole("button", { name: "適合畫面" })).toBeVisible();
  await expect(page.getByRole("button", { name: "⋯" })).toHaveCount(0);
});

Then("題目卡浮在計算紙上方且不推移計算紙", async ({ page }) => {
  const card = page.getByTestId("fullscreen-problem-card");
  await expect(card).toBeVisible();
  const before = canvasBoxBaseline.get(page);
  const after = await canvasBox(page);
  expect(before).toBeDefined();
  expect(after.x).toBeCloseTo(before?.x ?? after.x, 0);
  expect(after.y).toBeCloseTo(before?.y ?? after.y, 0);
  expect(after.width).toBeCloseTo(before?.width ?? after.width, 0);
  expect(after.height).toBeCloseTo(before?.height ?? after.height, 0);
  const cardBox = await card.boundingBox();
  expect(cardBox).not.toBeNull();
  if (!cardBox) {
    throw new Error("problem card missing");
  }
  expect(cardBox.y + cardBox.height).toBeGreaterThan(after.y);
  expect(cardBox.y).toBeLessThan(after.y + after.height);
});

Then("題目卡約佔手機畫面一半且可閱讀", async ({ page }) => {
  const card = page.getByTestId("fullscreen-problem-card");
  await expect(card).toBeVisible();
  await expect(page.getByAltText("全螢幕題目")).toBeVisible();
  const cardBox = await card.boundingBox();
  const viewport = page.viewportSize();
  const imageBox = await page.getByAltText("全螢幕題目").boundingBox();
  expect(cardBox).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(imageBox).not.toBeNull();
  if (!cardBox || !viewport || !imageBox) {
    throw new Error("problem card layout missing");
  }
  expect(cardBox.height).toBeGreaterThanOrEqual(viewport.height * 0.4);
  expect(cardBox.height).toBeLessThanOrEqual(viewport.height * 0.62);
  expect(imageBox.height).toBeGreaterThanOrEqual(120);
});

Then("題目卡顯示可閱讀的題目", async ({ page }) => {
  await expect(page.getByTestId("fullscreen-problem-card")).toBeVisible();
  const image = page.getByAltText("全螢幕題目");
  await expect(image).toBeVisible();
  const imageBox = await image.boundingBox();
  expect(imageBox).not.toBeNull();
  if (!imageBox) {
    throw new Error("problem image missing");
  }
  expect(imageBox.height).toBeGreaterThanOrEqual(120);
  expect(imageBox.width).toBeGreaterThanOrEqual(120);
});

Then("題目卡關閉", async ({ page }) => {
  await expect(page.getByTestId("fullscreen-problem-card")).toHaveCount(0);
});

Then("題目卡顯示", async ({ page }) => {
  await expect(page.getByTestId("fullscreen-problem-card")).toBeVisible();
  await expect(page.getByAltText("全螢幕題目")).toBeVisible();
});

Then("計算紙縮放與平移維持不變", async ({ page }) => {
  const before = viewAndInkBaseline.get(page);
  const after = await readCanvasView(page);
  expect(before).toBeDefined();
  expect(after.scale).toBeCloseTo(before?.scale ?? after.scale, 3);
  expect(after.offsetX).toBeCloseTo(before?.offsetX ?? after.offsetX, 1);
  expect(after.offsetY).toBeCloseTo(before?.offsetY ?? after.offsetY, 1);
});

Then("計算紙筆跡比關閉題目卡前更多", async ({ page }) => {
  const before = viewAndInkBaseline.get(page);
  expect(before).toBeDefined();
  expect(await countStrokes(page)).toBeGreaterThan(before?.strokes ?? 0);
});

Then("全螢幕計算紙工具列維持單列", async ({ page }) => {
  const toolbar = page.getByTestId("scratchpad-toolbar");
  await expect(toolbar).toBeVisible();
  const box = await toolbar.boundingBox();
  expect(box).not.toBeNull();
  if (!box) {
    throw new Error("toolbar missing");
  }
  expect(box.height).toBeLessThanOrEqual(52);
  const ys = await toolbar.evaluate((node) =>
    Array.from(node.querySelectorAll("button"))
      .filter((button) => {
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .map((button) => Math.round(button.getBoundingClientRect().y)),
  );
  expect(ys.length).toBeGreaterThan(4);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(4);
});

Then("畫筆、橡皮擦、復原、抓手、換頁與返回仍可見", async ({ page }) => {
  for (const name of ["畫筆", "橡皮擦", "復原", "✋ 抓手", "第 1 頁計算紙", "返回"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
});

Then("清除與適合畫面不在工具列上直接顯示", async ({ page }) => {
  await expect(page.getByRole("toolbar", { name: "計算紙工具" }).getByRole("button", { name: "清除" })).toHaveCount(0);
  await expect(
    page.getByRole("toolbar", { name: "計算紙工具" }).getByRole("button", { name: "適合畫面" }),
  ).toHaveCount(0);
});

Then("更多選單顯示清除與適合畫面", async ({ page }) => {
  const menu = page.getByRole("menu", { name: "更多計算紙工具" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "清除" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "適合畫面" })).toBeVisible();
});
