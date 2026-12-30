import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const problemImage = path.join(__dirname, "fixtures", "problem.png");

export async function chooseProblemImage(page: Page) {
  await page.getByTestId("problem-file-input").setInputFiles(problemImage);
  await expect(page.getByTestId("image-cropper")).toBeVisible();
}

export async function importProblem(
  page: Page,
  options?: { sourceKind?: "作業" | "試卷"; crop?: boolean },
) {
  await chooseProblemImage(page);
  if (options?.sourceKind) {
    await page.getByRole("button", { name: options.sourceKind }).click();
  }
  if (options?.crop) {
    await page.getByRole("button", { name: "框選這題並開始" }).click();
  } else {
    await page.getByRole("button", { name: "直接用整張" }).click();
  }
  await expect(page.getByRole("button", { name: "展開題目" })).toBeVisible();
  await expect(page.getByTestId("problem-preview")).toBeVisible();
}
