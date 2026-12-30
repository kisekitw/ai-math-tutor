import { beforeAll, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { HandwritingCanvas } from "./HandwritingCanvas";

beforeAll(() => {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub;
});

test("canvas offers three labeled pen colors with the charcoal pen selected", () => {
  render(<HandwritingCanvas />);

  for (const name of ["黑色筆", "藍綠筆", "珊瑚紅筆"]) {
    const buttons = screen.getAllByRole("button", { name });
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons[0]?.getAttribute("title")).toBe(name);
  }

  expect(
    screen.getAllByRole("button", { name: "黑色筆" })[0]?.getAttribute("aria-pressed"),
  ).toBe("true");
});
