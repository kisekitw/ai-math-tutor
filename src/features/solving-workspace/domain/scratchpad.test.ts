import { describe, expect, test } from "vitest";
import {
  MAX_SCRATCHPAD_PAGES,
  SCRATCHPAD_PAGE_LIMIT_MESSAGE,
  activeScratchpadPage,
  addScratchpadPage,
  canAddScratchpadPage,
  createScratchpad,
  selectNonBlankSnapshots,
  switchScratchpadPage,
  updateScratchpadPage,
} from "./scratchpad";

describe("createScratchpad", () => {
  test("starts with one blank page", () => {
    expect(createScratchpad()).toEqual({
      pages: [{ id: "page-1", hasInk: false }],
      activeIndex: 0,
    });
    expect(MAX_SCRATCHPAD_PAGES).toBe(6);
    expect(SCRATCHPAD_PAGE_LIMIT_MESSAGE).toBe("最多 6 頁計算紙");
  });
});

describe("addScratchpadPage", () => {
  test("adds a blank page and switches to it", () => {
    const next = addScratchpadPage(createScratchpad(), "page-2");
    expect(next.pages).toHaveLength(2);
    expect(next.activeIndex).toBe(1);
    expect(next.pages[1]).toEqual({ id: "page-2", hasInk: false });
  });

  test("stops at six pages and ignores a blank page id", () => {
    let state = createScratchpad("p1");
    for (let index = 2; index <= 6; index += 1) {
      state = addScratchpadPage(state, `p${index}`);
    }
    expect(state.pages).toHaveLength(6);
    expect(canAddScratchpadPage(state)).toBe(false);
    expect(addScratchpadPage(state, "p7")).toBe(state);
    expect(addScratchpadPage(createScratchpad(), "  ")).toEqual(
      createScratchpad(),
    );
  });
});

describe("switchScratchpadPage", () => {
  test("switches to an existing page and keeps page records", () => {
    const withInk = updateScratchpadPage(createScratchpad(), 0, {
      hasInk: true,
      snapshotDataUrl: "data:image/png;base64,aaa",
    });
    const twoPages = addScratchpadPage(withInk, "page-2");
    const back = switchScratchpadPage(twoPages, 0);
    expect(back.activeIndex).toBe(0);
    expect(back.pages[0]?.hasInk).toBe(true);
    expect(back.pages[0]?.snapshotDataUrl).toBe("data:image/png;base64,aaa");
  });

  test("ignores an out-of-range or current index", () => {
    const state = createScratchpad();
    expect(switchScratchpadPage(state, 0)).toBe(state);
    expect(switchScratchpadPage(state, 1)).toBe(state);
    expect(switchScratchpadPage(state, -1)).toBe(state);
    expect(switchScratchpadPage(state, 1.5)).toBe(state);
  });
});

describe("updateScratchpadPage", () => {
  test("stores ink and snapshot, then clears both when the page is blank", () => {
    const inked = updateScratchpadPage(createScratchpad(), 0, {
      hasInk: true,
      snapshotDataUrl: "data:image/png;base64,ink",
    });
    expect(inked.pages[0]).toEqual({
      id: "page-1",
      hasInk: true,
      snapshotDataUrl: "data:image/png;base64,ink",
    });
    expect(
      updateScratchpadPage(inked, 0, { hasInk: false }).pages[0],
    ).toEqual({ id: "page-1", hasInk: false });
  });

  test("ignores an unknown page index", () => {
    const state = createScratchpad();
    expect(updateScratchpadPage(state, 3, { hasInk: true })).toBe(state);
  });
});

describe("selectNonBlankSnapshots", () => {
  test("returns only pages that have ink and a snapshot", () => {
    let state = createScratchpad("p1");
    state = updateScratchpadPage(state, 0, {
      hasInk: true,
      snapshotDataUrl: "snap-1",
    });
    state = addScratchpadPage(state, "p2");
    state = updateScratchpadPage(state, 1, { hasInk: true });
    state = addScratchpadPage(state, "p3");
    state = updateScratchpadPage(state, 2, {
      hasInk: true,
      snapshotDataUrl: "snap-3",
    });
    expect(selectNonBlankSnapshots(state)).toEqual(["snap-1", "snap-3"]);
  });

  test("returns an empty list when every page is blank", () => {
    expect(selectNonBlankSnapshots(createScratchpad())).toEqual([]);
  });
});

test("activeScratchpadPage reads the current page", () => {
  const state = addScratchpadPage(createScratchpad(), "page-2");
  expect(activeScratchpadPage(state)?.id).toBe("page-2");
  expect(activeScratchpadPage({ pages: [], activeIndex: 0 })).toBeNull();
});
