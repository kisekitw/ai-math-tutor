import { expect, test, type Page } from "@playwright/test";
import { chooseProblemImage, importProblem } from "./helpers";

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

async function assertLatestReplyInChatScroller(page: Page) {
  const scroller = page.getByTestId("chat-scroller");
  const latest = page.locator("article").filter({ hasText: "？" }).last();
  await expect(latest).toBeVisible();
  const scrollerBox = await scroller.boundingBox();
  const replyBox = await latest.boundingBox();
  expect(scrollerBox).not.toBeNull();
  expect(replyBox).not.toBeNull();
  if (!scrollerBox || !replyBox) {
    throw new Error("chat scroller or latest reply missing");
  }
  expect(replyBox.y).toBeGreaterThanOrEqual(scrollerBox.y - 1);
  expect(replyBox.y + replyBox.height).toBeLessThanOrEqual(
    scrollerBox.y + scrollerBox.height + 1,
  );
}

async function assertSubmitFullyClickable(page: Page) {
  const submit = page.getByRole("button", { name: "送出算式給老師" });
  await expect(submit).toBeVisible();
  const box = await submit.boundingBox();
  expect(box).not.toBeNull();
  if (!box) {
    throw new Error("submit button missing");
  }
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  if (!viewport) {
    throw new Error("viewport missing");
  }
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  const hit = await page.evaluate(
    ({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      return node instanceof HTMLElement
        ? node.closest("button")?.textContent?.trim() ?? node.tagName
        : null;
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(hit).toBe("送出算式給老師");
}

test.describe("Usability Gate", () => {
  test("G1 desktop has no overflow, clipping, or undersized tap targets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    await chooseProblemImage(page);
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
    await page.getByRole("button", { name: "直接用整張" }).click();
    await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    await page.getByRole("button", { name: "← 學習中心" }).click();
    await expect(page.getByTestId("learning-center")).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    const clipped = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("button")).some((button) => {
        const rect = button.getBoundingClientRect();
        return rect.right > window.innerWidth + 1 || rect.left < -1;
      });
    });
    expect(clipped).toBe(false);
  });

  test("G1 mobile has no overflow, clipping, or undersized tap targets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    await chooseProblemImage(page);
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
    await page.getByRole("button", { name: "直接用整張" }).click();
    await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
    await page.getByRole("button", { name: "展開題目" }).click();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
    await assertSubmitFullyClickable(page);
    await page.getByRole("button", { name: "收合題目" }).click();
    await page.getByRole("button", { name: "家教對話" }).click();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    await page.getByRole("button", { name: "← 學習中心" }).click();
    await expect(page.getByTestId("learning-center")).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
  });

  test("G2 desktop workspace owns the 1440x900 viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await importProblem(page);

    const canvas = page.getByLabel("手寫計算紙");
    const chat = page.getByRole("heading", { name: "AI 家教" });
    await expect(canvas).toBeVisible();
    await expect(chat).toBeVisible();

    const canvasBox = await canvas.boundingBox();
    const chatBox = await chat.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(chatBox).not.toBeNull();
    if (!canvasBox || !chatBox) {
      throw new Error("workspace regions missing");
    }
    expect(canvasBox.y).toBeLessThan(900);
    expect(chatBox.y).toBeLessThan(900);
    expect(canvasBox.height).toBeGreaterThan(280);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "展開題目" }).click();
    await assertSubmitFullyClickable(page);
  });

  test("G3 problem detail starts collapsed and opens in one click", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await importProblem(page);

    await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
    await expect(page.getByTestId("problem-preview")).toHaveText(
      "解方程式：2x + 3 = 11。請寫出計算過程。",
    );
    await expect(page.getByAltText("匯入的數學題")).toHaveCount(0);
    await page.getByRole("button", { name: "展開題目" }).click();
    await expect(page.getByAltText("匯入的數學題")).toBeVisible();
    await expect(
      page.getByText("解方程式：2x + 3 = 11。請寫出計算過程。"),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "收合題目" }).click();
    await page.getByRole("button", { name: "家教對話" }).click();
    await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
    await expect(page.getByTestId("problem-preview")).toBeVisible();
  });

  test("G4 icon-only tools are labeled and domain actions keep visible text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(
      page.getByRole("button", { name: "拍照", exact: true }),
    ).toHaveText("拍照");
    await expect(page.getByRole("button", { name: "用手機拍照" })).toHaveText(
      "用手機拍照",
    );
    await expect(page.getByRole("button", { name: "選擇圖片" })).toHaveText(
      "選擇圖片",
    );

    await importProblem(page);

    for (const name of [
      "畫筆",
      "橡皮擦",
      "復原",
      "清除",
      "黑色筆",
      "藍綠筆",
      "珊瑚紅筆",
    ]) {
      const button = page.getByRole("button", { name });
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute("aria-label", name);
      await expect(button).toHaveAttribute("title", name);
    }

    await expect(
      page.getByRole("button", { name: "送出算式給老師" }),
    ).toHaveText("送出算式給老師");
    await expect(page.getByRole("button", { name: "← 學習中心" })).toHaveText(
      "← 學習中心",
    );
  });

  test("G5 core loop keeps bottom ink and latest tutor reply in view", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await importProblem(page);

    const canvas = page.getByLabel("手寫計算紙");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) {
      throw new Error("canvas missing");
    }
    await page.mouse.move(box.x + 28, box.y + box.height - 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 170, box.y + box.height - 16, { steps: 10 });
    await page.mouse.up();
    const inkBefore = await countDarkPixels(page);
    expect(inkBefore).toBeGreaterThan(20);

    await page.getByRole("button", { name: "展開題目" }).click();
    await page.getByRole("button", { name: "收合題目" }).click();
    const inkAfter = await countDarkPixels(page);
    expect(inkAfter).toBeGreaterThan(20);

    await page.getByRole("button", { name: "家教對話" }).click();
    await page.getByRole("button", { name: "計算紙" }).click();
    const inkAfterTab = await countDarkPixels(page);
    expect(inkAfterTab).toBeGreaterThan(20);

    await page.getByRole("button", { name: "送出算式給老師" }).click();
    const tutorReplies = page.locator("article").filter({ hasText: "？" });
    await expect(tutorReplies).toHaveCount(1);
    await page.getByRole("button", { name: "給我提示" }).click();
    await expect(tutorReplies).toHaveCount(2);
    await page.getByRole("button", { name: "舉個例子" }).click();
    await expect(tutorReplies).toHaveCount(3);
    await page.getByLabel("想問老師的話").fill("我還在想常數項要怎麼處理。");
    await page.getByRole("button", { name: "送出", exact: true }).click();
    await expect(tutorReplies).toHaveCount(4);
    await assertLatestReplyInChatScroller(page);
    await page.getByRole("button", { name: "展開題目" }).click();
    await assertLatestReplyInChatScroller(page);
    await page.getByRole("button", { name: "收合題目" }).click();

    await page.setViewportSize({ width: 1440, height: 900 });
    const latest = tutorReplies.last();
    await expect(latest).toBeVisible();
    const replyBox = await latest.boundingBox();
    expect(replyBox).not.toBeNull();
    if (!replyBox) {
      throw new Error("latest tutor reply missing");
    }
    expect(replyBox.y + replyBox.height).toBeLessThanOrEqual(900);
    await expect(page.getByText("解題中")).toBeVisible();
  });
});
