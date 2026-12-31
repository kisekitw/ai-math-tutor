import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "./page";

test("empty workspace asks the student to photograph or upload a math problem", () => {
  render(<Page />);

  expect(
    screen.getByRole("heading", { level: 1, name: "AI 數學家教" }),
  ).toBeDefined();
  expect(
    screen.getByRole("heading", { level: 2, name: "拍下或上傳數學題" }),
  ).toBeDefined();
  expect(screen.getByRole("button", { name: "拍照" })).toBeDefined();
  expect(screen.getByRole("button", { name: "選擇圖片" })).toBeDefined();
  expect(screen.getByRole("button", { name: "用手機拍照" })).toBeDefined();
  expect(screen.getByRole("button", { name: "AI 設定" })).toBeDefined();
  expect(screen.getByText("支援 JPG、PNG，最大 5MB")).toBeDefined();
});
