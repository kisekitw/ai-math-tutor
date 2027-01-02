export const SHEET_WIDTH = 720;
export const SHEET_HEIGHT = 960;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 4;
export const PALM_CONTACT_PX = 140;

export type Point = { x: number; y: number };

export type Size = { width: number; height: number };

export type Viewport = {
  scale: number;
  offsetX: number;
  offsetY: number;
};

export const SHEET_SIZE: Size = {
  width: SHEET_WIDTH,
  height: SHEET_HEIGHT,
};

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return MIN_SCALE;
  }
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function screenToSheet(viewport: Viewport, screen: Point): Point {
  const scale = viewport.scale === 0 ? MIN_SCALE : viewport.scale;
  return {
    x: (screen.x - viewport.offsetX) / scale,
    y: (screen.y - viewport.offsetY) / scale,
  };
}

export function sheetToScreen(viewport: Viewport, sheet: Point): Point {
  return {
    x: sheet.x * viewport.scale + viewport.offsetX,
    y: sheet.y * viewport.scale + viewport.offsetY,
  };
}

export function fitViewport(view: Size, sheet: Size = SHEET_SIZE): Viewport {
  const width = Math.max(view.width, 1);
  const height = Math.max(view.height, 1);
  const scale = Math.min(width / sheet.width, height / sheet.height);
  return {
    scale,
    offsetX: (width - sheet.width * scale) / 2,
    offsetY: (height - sheet.height * scale) / 2,
  };
}

export function coverViewport(view: Size, sheet: Size = SHEET_SIZE): Viewport {
  const width = Math.max(view.width, 1);
  const height = Math.max(view.height, 1);
  const scale = clampScale(
    Math.max(width / sheet.width, height / sheet.height),
  );
  return clampViewport(
    {
      scale,
      offsetX: (width - sheet.width * scale) / 2,
      offsetY: (height - sheet.height * scale) / 2,
    },
    view,
    sheet,
  );
}

export function clampViewport(
  viewport: Viewport,
  view: Size,
  sheet: Size = SHEET_SIZE,
): Viewport {
  const scale = viewport.scale;
  const sheetWidth = sheet.width * scale;
  const sheetHeight = sheet.height * scale;
  return {
    scale,
    offsetX: clampOffset(viewport.offsetX, view.width, sheetWidth),
    offsetY: clampOffset(viewport.offsetY, view.height, sheetHeight),
  };
}

export function panBy(
  viewport: Viewport,
  dx: number,
  dy: number,
  view: Size,
  sheet: Size = SHEET_SIZE,
): Viewport {
  return clampViewport(
    {
      scale: viewport.scale,
      offsetX: viewport.offsetX + dx,
      offsetY: viewport.offsetY + dy,
    },
    view,
    sheet,
  );
}

export function zoomAt(
  viewport: Viewport,
  nextScale: number,
  anchor: Point,
  view: Size,
  sheet: Size = SHEET_SIZE,
): Viewport {
  const scale = clampScale(nextScale);
  const sheetPoint = screenToSheet(viewport, anchor);
  return clampViewport(
    {
      scale,
      offsetX: anchor.x - sheetPoint.x * scale,
      offsetY: anchor.y - sheetPoint.y * scale,
    },
    view,
    sheet,
  );
}

export function pinchViewport(
  viewport: Viewport,
  previousMid: Point,
  nextMid: Point,
  previousDistance: number,
  nextDistance: number,
  view: Size,
  sheet: Size = SHEET_SIZE,
): Viewport {
  const ratio =
    previousDistance <= 0 ? 1 : nextDistance / previousDistance;
  const zoomed = zoomAt(
    viewport,
    viewport.scale * ratio,
    previousMid,
    view,
    sheet,
  );
  return panBy(
    zoomed,
    nextMid.x - previousMid.x,
    nextMid.y - previousMid.y,
    view,
    sheet,
  );
}

export function wheelZoomScale(scale: number, deltaY: number): number {
  const factor = deltaY < 0 ? 1.1 : 1 / 1.1;
  return clampScale(scale * factor);
}

export function isSheetFullyVisible(
  viewport: Viewport,
  view: Size,
  sheet: Size = SHEET_SIZE,
): boolean {
  const topLeft = sheetToScreen(viewport, { x: 0, y: 0 });
  const bottomRight = sheetToScreen(viewport, {
    x: sheet.width,
    y: sheet.height,
  });
  return (
    topLeft.x >= -1 &&
    topLeft.y >= -1 &&
    bottomRight.x <= view.width + 1 &&
    bottomRight.y <= view.height + 1
  );
}

export function isSheetPointVisible(
  viewport: Viewport,
  view: Size,
  sheetPoint: Point,
): boolean {
  const screen = sheetToScreen(viewport, sheetPoint);
  return (
    screen.x >= 0 &&
    screen.y >= 0 &&
    screen.x <= view.width &&
    screen.y <= view.height
  );
}

function clampOffset(
  offset: number,
  viewSize: number,
  sheetSize: number,
): number {
  if (sheetSize <= viewSize) {
    return (viewSize - sheetSize) / 2;
  }
  return Math.min(0, Math.max(viewSize - sheetSize, offset));
}
