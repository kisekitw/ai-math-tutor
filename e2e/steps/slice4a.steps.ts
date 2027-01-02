import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { problemImage } from "../helpers";
import { tryGetWorld } from "../support/phone-upload";

const { Given, When, Then } = createBdd();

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
  const world = tryGetWorld(page);
  const target = world?.desktop ?? page;
  await expect(target.getByText(text)).toBeVisible();
});

type CanvasView = {
  scale: number;
  offsetX: number;
  offsetY: number;
  sheetWidth: number;
  sheetHeight: number;
  width: number;
  height: number;
};

const inkBaseline = new WeakMap<Page, number>();
const viewBaseline = new WeakMap<Page, CanvasView>();
const submittedSnapshots = new WeakMap<Page, string>();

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
      sheetWidth: Number(canvas.dataset.sheetWidth ?? "0"),
      sheetHeight: Number(canvas.dataset.sheetHeight ?? "0"),
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    };
  });
}

async function canvasBox(page: Page) {
  const canvas = page.getByLabel("手寫計算紙");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("canvas has no bounding box");
  }
  return box;
}

async function dispatchPointer(
  page: Page,
  type: "pointerdown" | "pointermove" | "pointerup",
  init: {
    pointerId: number;
    pointerType: string;
    clientX: number;
    clientY: number;
    width?: number;
    height?: number;
  },
) {
  await page.getByLabel("手寫計算紙").dispatchEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: init.pointerId,
    pointerType: init.pointerType,
    clientX: init.clientX,
    clientY: init.clientY,
    width: init.width ?? 1,
    height: init.height ?? 1,
    buttons: type === "pointerup" ? 0 : 1,
    isPrimary: init.pointerId === 1,
  });
}

async function strokeWithPointer(
  page: Page,
  pointerType: string,
  pointerId: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  size?: { width: number; height: number },
) {
  await dispatchPointer(page, "pointerdown", {
    pointerId,
    pointerType,
    clientX: from.x,
    clientY: from.y,
    width: size?.width,
    height: size?.height,
  });
  await dispatchPointer(page, "pointermove", {
    pointerId,
    pointerType,
    clientX: to.x,
    clientY: to.y,
    width: size?.width,
    height: size?.height,
  });
  await dispatchPointer(page, "pointerup", {
    pointerId,
    pointerType,
    clientX: to.x,
    clientY: to.y,
    width: size?.width,
    height: size?.height,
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

async function rememberInk(page: Page) {
  inkBaseline.set(page, await countStrokes(page));
}

async function rememberView(page: Page) {
  viewBaseline.set(page, await readCanvasView(page));
}

async function zoomWithCtrlWheel(page: Page, deltaY: number) {
  const box = await canvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, deltaY);
  await page.keyboard.up("Control");
}

Then("計算紙佔滿畫面", async ({ page }) => {
  const pane = page.getByTestId("scratchpad-pane");
  await expect(pane).toBeVisible();
  const box = await pane.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (!box || !viewport) {
    throw new Error("fullscreen pane missing");
  }
  expect(box.width).toBeGreaterThan(viewport.width * 0.95);
  expect(box.height).toBeGreaterThan(viewport.height * 0.95);
  await expect(page.getByLabel("手寫計算紙")).toBeVisible();
});

Then("計算紙工具列仍可使用顏色、橡皮擦與換頁", async ({ page }) => {
  await expect(page.getByRole("button", { name: "橡皮擦" })).toBeVisible();
  await expect(page.getByRole("button", { name: "第 1 頁計算紙" })).toBeVisible();
  await expect(page.getByRole("button", { name: "新增計算紙頁" })).toBeVisible();
  const color = page.getByRole("button", { name: "珊瑚紅筆" }).first();
  await expect(color).toBeVisible();
});

Then("畫面回到雙欄解題版面", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "AI 家教" })).toBeVisible();
  await expect(page.getByRole("button", { name: "全螢幕" })).toBeVisible();
  await expect(page.getByLabel("手寫計算紙")).toBeVisible();
});

When("學生將計算紙放大到 200%", async ({ page }) => {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const view = await readCanvasView(page);
    if (view.scale >= 1.95) {
      break;
    }
    await zoomWithCtrlWheel(page, -80);
  }
  const view = await readCanvasView(page);
  expect(view.scale).toBeGreaterThanOrEqual(1.95);
  expect(view.scale).toBeLessThanOrEqual(2.2);
});

When("學生在計算紙畫一筆", async ({ page }) => {
  await drawStroke(page);
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

Then("整張計算紙都在畫面內", async ({ page }) => {
  const view = await readCanvasView(page);
  const left = view.offsetX;
  const top = view.offsetY;
  const right = view.offsetX + view.sheetWidth * view.scale;
  const bottom = view.offsetY + view.sheetHeight * view.scale;
  expect(left).toBeGreaterThanOrEqual(-1);
  expect(top).toBeGreaterThanOrEqual(-1);
  expect(right).toBeLessThanOrEqual(view.width + 1);
  expect(bottom).toBeLessThanOrEqual(view.height + 1);
});

Then("計算紙縮放範圍維持在 50% 到 400%", async ({ page }) => {
  const fitted = await readCanvasView(page);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await zoomWithCtrlWheel(page, -80);
  }
  expect((await readCanvasView(page)).scale).toBeLessThanOrEqual(4.001);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await zoomWithCtrlWheel(page, 80);
  }
  const shrunk = await readCanvasView(page);
  expect(shrunk.scale).toBeGreaterThanOrEqual(Math.min(0.5, fitted.scale) - 0.001);
  expect(shrunk.scale).toBeLessThanOrEqual(4.001);
});

When("學生用觸控筆在計算紙畫一筆", async ({ page }) => {
  const box = await canvasBox(page);
  await strokeWithPointer(
    page,
    "pen",
    11,
    { x: box.x + 48, y: box.y + 48 },
    { x: box.x + 160, y: box.y + 96 },
  );
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

When("學生用手指在計算紙上平移", async ({ page }) => {
  await rememberInk(page);
  await rememberView(page);
  const box = await canvasBox(page);
  await strokeWithPointer(
    page,
    "touch",
    21,
    { x: box.x + 80, y: box.y + 80 },
    { x: box.x + 140, y: box.y + 120 },
  );
});

When("學生用雙指在計算紙上縮放", async ({ page }) => {
  await rememberInk(page);
  await rememberView(page);
  const box = await canvasBox(page);
  const first = { x: box.x + 70, y: box.y + 90 };
  const second = { x: box.x + 130, y: box.y + 90 };
  await dispatchPointer(page, "pointerdown", {
    pointerId: 31,
    pointerType: "touch",
    clientX: first.x,
    clientY: first.y,
  });
  await dispatchPointer(page, "pointerdown", {
    pointerId: 32,
    pointerType: "touch",
    clientX: second.x,
    clientY: second.y,
  });
  await dispatchPointer(page, "pointermove", {
    pointerId: 31,
    pointerType: "touch",
    clientX: first.x - 30,
    clientY: first.y,
  });
  await dispatchPointer(page, "pointermove", {
    pointerId: 32,
    pointerType: "touch",
    clientX: second.x + 30,
    clientY: second.y,
  });
  await dispatchPointer(page, "pointerup", {
    pointerId: 31,
    pointerType: "touch",
    clientX: first.x - 30,
    clientY: first.y,
  });
  await dispatchPointer(page, "pointerup", {
    pointerId: 32,
    pointerType: "touch",
    clientX: second.x + 30,
    clientY: second.y,
  });
});

When("學生用手掌觸碰計算紙", async ({ page }) => {
  await rememberInk(page);
  const box = await canvasBox(page);
  await strokeWithPointer(
    page,
    "touch",
    41,
    { x: box.x + 60, y: box.y + 70 },
    { x: box.x + 150, y: box.y + 110 },
    { width: 160, height: 160 },
  );
});

Then("計算紙沒有新增筆跡", async ({ page }) => {
  const before = inkBaseline.get(page) ?? 0;
  expect(await countStrokes(page)).toBe(before);
});

Then("計算紙縮放比例已改變", async ({ page }) => {
  const before = viewBaseline.get(page);
  const after = await readCanvasView(page);
  expect(before).toBeDefined();
  expect(after.scale).not.toBeCloseTo(before?.scale ?? after.scale, 3);
});

Given("學生使用 390x844 觸控螢幕", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
});

When("學生用單指在計算紙畫一筆", async ({ page }) => {
  const box = await canvasBox(page);
  await strokeWithPointer(
    page,
    "touch",
    51,
    { x: box.x + 40, y: box.y + 50 },
    { x: box.x + 150, y: box.y + 100 },
  );
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

When("學生用雙指平移並縮放計算紙", async ({ page }) => {
  await rememberInk(page);
  await rememberView(page);
  const box = await canvasBox(page);
  await dispatchPointer(page, "pointerdown", {
    pointerId: 61,
    pointerType: "touch",
    clientX: box.x + 60,
    clientY: box.y + 80,
  });
  await dispatchPointer(page, "pointerdown", {
    pointerId: 62,
    pointerType: "touch",
    clientX: box.x + 120,
    clientY: box.y + 80,
  });
  await dispatchPointer(page, "pointermove", {
    pointerId: 61,
    pointerType: "touch",
    clientX: box.x + 40,
    clientY: box.y + 110,
  });
  await dispatchPointer(page, "pointermove", {
    pointerId: 62,
    pointerType: "touch",
    clientX: box.x + 150,
    clientY: box.y + 110,
  });
  await dispatchPointer(page, "pointerup", {
    pointerId: 61,
    pointerType: "touch",
    clientX: box.x + 40,
    clientY: box.y + 110,
  });
  await dispatchPointer(page, "pointerup", {
    pointerId: 62,
    pointerType: "touch",
    clientX: box.x + 150,
    clientY: box.y + 110,
  });
});

When("學生用單指在計算紙上平移", async ({ page }) => {
  await rememberInk(page);
  const box = await canvasBox(page);
  await strokeWithPointer(
    page,
    "touch",
    71,
    { x: box.x + 70, y: box.y + 90 },
    { x: box.x + 130, y: box.y + 140 },
  );
});

When("學生用滑鼠在計算紙畫一筆", async ({ page }) => {
  await drawStroke(page);
  expect(await countDarkPixels(page)).toBeGreaterThan(20);
});

When("學生用滾輪平移計算紙", async ({ page }) => {
  await rememberView(page);
  const box = await canvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 24);
});

Then("計算紙視角已平移", async ({ page }) => {
  const before = viewBaseline.get(page);
  const after = await readCanvasView(page);
  expect(before).toBeDefined();
  expect(
    after.offsetX !== before?.offsetX || after.offsetY !== before?.offsetY,
  ).toBe(true);
});

When("學生按住 Ctrl 並滾動滾輪", async ({ page }) => {
  await rememberView(page);
  await zoomWithCtrlWheel(page, -80);
});

When("學生按住 Command 並滾動滾輪", async ({ page }) => {
  await rememberView(page);
  const box = await canvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Meta");
  await page.mouse.wheel(0, -80);
  await page.keyboard.up("Meta");
});

When("學生平移計算紙使該筆跡離開畫面", async ({ page }) => {
  const box = await canvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let attempt = 0; attempt < 16; attempt += 1) {
    await page.mouse.wheel(80, 80);
  }
  expect(await countDarkPixels(page)).toBeLessThan(20);
});

When("學生送出算式給老師", async ({ page }) => {
  const requestPromise = page.waitForRequest(
    (request) =>
      request.url().includes("/api/tutor/guide") && request.method() === "POST",
  );
  await page.getByRole("button", { name: "送出算式給老師" }).click();
  const request = await requestPromise;
  const payload = request.postDataJSON() as {
    canvasSnapshotDataUrl?: string;
    canvasSnapshotDataUrls?: string[];
  };
  const snapshot =
    payload.canvasSnapshotDataUrls?.[0] ?? payload.canvasSnapshotDataUrl ?? "";
  submittedSnapshots.set(page, snapshot);
});

Then("送給老師的計算紙影像包含整張紙上的筆跡", async ({ page }) => {
  const snapshot = submittedSnapshots.get(page) ?? "";
  expect(snapshot.startsWith("data:image/png")).toBe(true);
  const ink = await page.evaluate(async (dataUrl) => {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) {
      return { width: image.width, height: image.height, dark: 0 };
    }
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let dark = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] < 60 && pixels[index + 1] < 60 && pixels[index + 2] < 60) {
        dark += 1;
      }
    }
    return { width: image.width, height: image.height, dark };
  }, snapshot);
  expect(ink.width).toBe(720);
  expect(ink.height).toBe(960);
  expect(ink.dark).toBeGreaterThan(20);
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
