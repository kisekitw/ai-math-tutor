import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const problemImage = path.join(__dirname, "fixtures", "problem.png");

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

async function importProblem(page: Page) {
  await page.getByTestId("problem-file-input").setInputFiles(problemImage);
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
}

test.describe("Usability Gate", () => {
  test("G1 desktop has no overflow, clipping, or undersized tap targets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);

    await importProblem(page);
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

    await importProblem(page);
    await assertNoHorizontalOverflow(page);
    await assertTapTargets(page);
    await page.getByRole("button", { name: "家教對話" }).click();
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
  });

  test("G3 problem detail starts collapsed and opens in one click", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await importProblem(page);

    await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
    await expect(page.getByAltText("匯入的數學題")).toHaveCount(0);
    await page.getByRole("button", { name: "展開題目" }).click();
    await expect(page.getByAltText("匯入的數學題")).toBeVisible();
    await expect(
      page.getByText("解方程式：2x + 3 = 11。請寫出計算過程。"),
    ).toBeVisible();
  });

  test("G4 icon-only tools are labeled and domain actions keep visible text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(page.getByRole("button", { name: "拍照" })).toHaveText("拍照");
    await expect(page.getByRole("button", { name: "選擇圖片" })).toHaveText(
      "選擇圖片",
    );

    await importProblem(page);

    for (const name of ["畫筆", "橡皮擦", "復原", "清除"]) {
      const button = page.getByRole("button", { name });
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute("aria-label", name);
      await expect(button).toHaveAttribute("title", name);
    }

    await expect(
      page.getByRole("button", { name: "送出算式給老師" }),
    ).toHaveText("送出算式給老師");
    await expect(page.getByRole("button", { name: "換題目" })).toHaveText(
      "換題目",
    );
  });
});
