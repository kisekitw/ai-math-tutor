export const MAX_SCRATCHPAD_PAGES = 6;

export const SCRATCHPAD_PAGE_LIMIT_MESSAGE = "最多 6 頁計算紙";

export type ScratchpadPage = {
  id: string;
  hasInk: boolean;
  snapshotDataUrl?: string;
};

export type ScratchpadState = {
  pages: ScratchpadPage[];
  activeIndex: number;
};

export function createScratchpad(pageId = "page-1"): ScratchpadState {
  return {
    pages: [{ id: pageId, hasInk: false }],
    activeIndex: 0,
  };
}

export function canAddScratchpadPage(state: ScratchpadState): boolean {
  return state.pages.length < MAX_SCRATCHPAD_PAGES;
}

export function addScratchpadPage(
  state: ScratchpadState,
  pageId: string,
): ScratchpadState {
  if (!canAddScratchpadPage(state) || pageId.trim().length === 0) {
    return state;
  }
  return {
    pages: [...state.pages, { id: pageId, hasInk: false }],
    activeIndex: state.pages.length,
  };
}

export function switchScratchpadPage(
  state: ScratchpadState,
  index: number,
): ScratchpadState {
  if (!Number.isInteger(index) || index < 0 || index >= state.pages.length) {
    return state;
  }
  if (index === state.activeIndex) {
    return state;
  }
  return { ...state, activeIndex: index };
}

export function updateScratchpadPage(
  state: ScratchpadState,
  index: number,
  update: { hasInk: boolean; snapshotDataUrl?: string },
): ScratchpadState {
  if (!Number.isInteger(index) || index < 0 || index >= state.pages.length) {
    return state;
  }

  const pages = state.pages.map((page, pageIndex) => {
    if (pageIndex !== index) {
      return page;
    }
    if (!update.hasInk) {
      return { id: page.id, hasInk: false };
    }
    return {
      id: page.id,
      hasInk: true,
      snapshotDataUrl: update.snapshotDataUrl,
    };
  });

  return { ...state, pages };
}

export function selectNonBlankSnapshots(state: ScratchpadState): string[] {
  const snapshots: string[] = [];
  for (const page of state.pages) {
    if (page.hasInk && page.snapshotDataUrl) {
      snapshots.push(page.snapshotDataUrl);
    }
  }
  return snapshots.slice(0, MAX_SCRATCHPAD_PAGES);
}

export function activeScratchpadPage(
  state: ScratchpadState,
): ScratchpadPage | null {
  return state.pages[state.activeIndex] ?? null;
}
