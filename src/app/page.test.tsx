import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "./page";

test("landing page shows the Traditional Chinese tutor shell", () => {
  render(<Page />);

  expect(
    screen.getByRole("heading", { level: 1, name: "AI 數學家教" }),
  ).toBeDefined();
  expect(
    screen.getByText("用提問陪你一步步想清楚數學題，而不是直接給出答案。"),
  ).toBeDefined();
  expect(
    screen.getByRole("heading", { level: 2, name: "學習工作區" }),
  ).toBeDefined();
  expect(
    screen.getByText(
      "工作區尚未開放。之後會在這裡加入拍照匯入題目、手寫演算與逐步引導。",
    ),
  ).toBeDefined();
});
