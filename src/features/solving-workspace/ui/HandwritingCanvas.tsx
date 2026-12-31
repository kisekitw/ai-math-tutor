"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  classifyPointer,
  idleGesture,
  routePointer,
  wheelIntent,
  type GestureState,
} from "../domain/gestures";
import {
  SHEET_HEIGHT,
  SHEET_SIZE,
  SHEET_WIDTH,
  coverViewport,
  fitViewport,
  panBy,
  pinchViewport,
  screenToSheet,
  wheelZoomScale,
  zoomAt,
  type Point,
  type Size,
  type Viewport,
} from "../domain/viewport";

export type CanvasPoint = Point;

export type CanvasStroke =
  | { tool: "pen"; color: PenColor; points: CanvasPoint[] }
  | { tool: "eraser"; points: CanvasPoint[] };

export type HandwritingCanvasHandle = {
  exportPngDataUrl: () => string;
  hasInk: () => boolean;
  exportStrokes: () => CanvasStroke[];
  restoreStrokes: (strokes: CanvasStroke[]) => void;
};

export type PenColor = "#262320" | "#1b6b63" | "#e05a3a";

type Tool = "pen" | "eraser";

type Stroke = CanvasStroke;

type ActivePointer = {
  kind: ReturnType<typeof classifyPointer>;
  x: number;
  y: number;
};

const DEFAULT_PEN_COLOR: PenColor = "#262320";
const PAPER_COLOR = "#fffdf9";
const DOT_COLOR = "#ddd3c2";
const DOT_SPACING = 20;
const DOT_RADIUS = 1.1;
const PEN_WIDTH = 2.4;
const ERASER_WIDTH = 18;
const GROUND_COLOR = "#f3eee4";
const BINDING_COLOR = "#cbbba3";
const MARGIN_COLOR = "#e0b4a8";
const BINDING_X = 16;
const BINDING_START_Y = 20;
const BINDING_GAP = 26;
const BINDING_OUTER_RADIUS = 5.6;
const BINDING_INNER_RADIUS = 3.4;
const MARGIN_X = 36;

const PEN_SWATCHES: { color: PenColor; label: string }[] = [
  { color: "#262320", label: "黑色筆" },
  { color: "#1b6b63", label: "藍綠筆" },
  { color: "#e05a3a", label: "珊瑚紅筆" },
];

export const HandwritingCanvas = forwardRef<
  HandwritingCanvasHandle,
  {
    compactToolbar?: boolean;
    leadingToolbar?: ReactNode;
    onAddPage?: () => void;
    canAddPage?: boolean;
  }
>(function HandwritingCanvas(
  {
    compactToolbar = false,
    leadingToolbar,
    onAddPage,
    canAddPage = true,
  },
  ref,
) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const currentStrokeRef = useRef<Stroke | null>(null);
    const viewportRef = useRef<Viewport>({ scale: 1, offsetX: 0, offsetY: 0 });
    const viewSizeRef = useRef<Size>({ width: 1, height: 1 });
    const layoutModeRef = useRef<"cover" | "fit" | "free">("cover");
    const gestureRef = useRef<GestureState>(idleGesture);
    const pointersRef = useRef<Map<number, ActivePointer>>(new Map());
    const stylusPresentRef = useRef(false);
    const handToolRef = useRef(false);
    const captureSupportedRef = useRef(true);
    const [tool, setTool] = useState<Tool>("pen");
    const [penColor, setPenColor] = useState<PenColor>(DEFAULT_PEN_COLOR);
    const [handTool, setHandTool] = useState(false);
    const [zoomPercent, setZoomPercent] = useState(100);
    const [overflowOpen, setOverflowOpen] = useState(false);
    const [, setStrokeCount] = useState(0);

    useImperativeHandle(ref, () => ({
      exportPngDataUrl: () => exportSheetPng(strokesRef.current),
      hasInk: () =>
        strokesRef.current.some(
          (stroke) => stroke.tool === "pen" && stroke.points.length > 0,
        ),
      exportStrokes: () =>
        strokesRef.current.map((stroke) => ({
          ...stroke,
          points: stroke.points.map((point) => ({ ...point })),
        })),
      restoreStrokes: (strokes: CanvasStroke[]) => {
        const canvas = canvasRef.current;
        strokesRef.current = strokes.map((stroke) => ({
          ...stroke,
          points: stroke.points.map((point) => ({ ...point })),
        }));
        currentStrokeRef.current = null;
        gestureRef.current = idleGesture;
        setStrokeCount(strokesRef.current.length);
        if (canvas) {
          paint(canvas);
        }
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }

      const resize = () => {
        const parent = canvas.parentElement;
        if (!parent) {
          return;
        }
        const rect = parent.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) {
          return;
        }
        const width = Math.floor(rect.width);
        const height = Math.floor(rect.height);
        const dpr = window.devicePixelRatio || 1;
        const nextWidth = Math.floor(width * dpr);
        const nextHeight = Math.floor(height * dpr);
        if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
          canvas.width = nextWidth;
          canvas.height = nextHeight;
        }
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        viewSizeRef.current = { width, height };
        if (layoutModeRef.current === "fit") {
          viewportRef.current = fitViewport(viewSizeRef.current);
        } else if (layoutModeRef.current === "cover") {
          viewportRef.current = coverViewport(viewSizeRef.current);
        } else {
          viewportRef.current = panBy(
            viewportRef.current,
            0,
            0,
            viewSizeRef.current,
          );
        }
        paint(canvas);
      };

      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const anchor = {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        };
        layoutModeRef.current = "free";
        if (wheelIntent(event.ctrlKey, event.metaKey) === "zoom") {
          viewportRef.current = zoomAt(
            viewportRef.current,
            wheelZoomScale(viewportRef.current.scale, event.deltaY),
            anchor,
            viewSizeRef.current,
          );
        } else {
          viewportRef.current = panBy(
            viewportRef.current,
            -event.deltaX,
            -event.deltaY,
            viewSizeRef.current,
          );
        }
        paint(canvas);
      };

      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(canvas.parentElement ?? canvas);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      return () => {
        observer.disconnect();
        canvas.removeEventListener("wheel", onWheel);
      };
    }, []);

    useLayoutEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width < 10) {
        return;
      }
      const parent = canvas.parentElement;
      if (!parent) {
        return;
      }
      const rect = parent.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) {
        paint(canvas);
        return;
      }
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      const dpr = window.devicePixelRatio || 1;
      const nextWidth = Math.floor(width * dpr);
      const nextHeight = Math.floor(height * dpr);
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        viewSizeRef.current = { width, height };
        if (layoutModeRef.current === "fit") {
          viewportRef.current = fitViewport(viewSizeRef.current);
        } else if (layoutModeRef.current === "cover") {
          viewportRef.current = coverViewport(viewSizeRef.current);
        } else {
          viewportRef.current = panBy(
            viewportRef.current,
            0,
            0,
            viewSizeRef.current,
          );
        }
      }
      paint(canvas);
    });

    function paint(canvas: HTMLCanvasElement) {
      const viewport = viewportRef.current;
      setZoomPercent(Math.round(viewport.scale * 100));
      canvas.dataset.scale = String(viewport.scale);
      canvas.dataset.offsetX = String(viewport.offsetX);
      canvas.dataset.offsetY = String(viewport.offsetY);
      canvas.dataset.sheetWidth = String(SHEET_WIDTH);
      canvas.dataset.sheetHeight = String(SHEET_HEIGHT);
      canvas.dataset.strokeCount = String(strokesRef.current.length);
      redrawViewport(canvas, strokesRef.current, currentStrokeRef.current, viewport);
    }

    function canvasPoint(event: { clientX: number; clientY: number }): Point {
      const canvas = canvasRef.current;
      if (!canvas) {
        return { x: 0, y: 0 };
      }
      const rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
    }

    function sheetPoint(event: { clientX: number; clientY: number }): Point {
      return screenToSheet(viewportRef.current, canvasPoint(event));
    }

    function touchCount(): number {
      let count = 0;
      for (const pointer of pointersRef.current.values()) {
        if (pointer.kind === "touch" || pointer.kind === "palm") {
          count += 1;
        }
      }
      return count;
    }

    function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
      event.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        captureSupportedRef.current = false;
      }
      const kind = classifyPointer(
        event.pointerType,
        event.width,
        event.height,
      );
      if (kind === "pen") {
        stylusPresentRef.current = true;
      }
      const screen = canvasPoint(event);
      pointersRef.current.set(event.pointerId, {
        kind,
        x: screen.x,
        y: screen.y,
      });
      const action = routePointer(kind, {
        stylusPresent: stylusPresentRef.current,
        handTool: handToolRef.current,
        activeTouchCount: touchCount(),
      });
      if (action === "ignore") {
        return;
      }
      if (action === "pinch") {
        currentStrokeRef.current = null;
        const touches = [...pointersRef.current.entries()].filter(
          ([, pointer]) => pointer.kind === "touch" || pointer.kind === "palm",
        );
        if (touches.length >= 2) {
          const first = touches[0];
          const second = touches[1];
          if (!first || !second) {
            return;
          }
          gestureRef.current = {
            mode: "pinch",
            pointerIds: [first[0], second[0]],
            lastMidX: (first[1].x + second[1].x) / 2,
            lastMidY: (first[1].y + second[1].y) / 2,
            lastDistance: distance(first[1], second[1]),
          };
        }
        paint(canvas);
        return;
      }
      if (action === "pan") {
        currentStrokeRef.current = null;
        gestureRef.current = {
          mode: "pan",
          pointerId: event.pointerId,
          lastX: screen.x,
          lastY: screen.y,
        };
        return;
      }
      const point = sheetPoint(event);
      if (!isOnSheet(point)) {
        return;
      }
      gestureRef.current = { mode: "draw", pointerId: event.pointerId };
      currentStrokeRef.current =
        tool === "eraser"
          ? { tool: "eraser", points: [point] }
          : { tool: "pen", color: penColor, points: [point] };
    }

    function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const screen = canvasPoint(event);
      const tracked = pointersRef.current.get(event.pointerId);
      if (tracked) {
        tracked.x = screen.x;
        tracked.y = screen.y;
      }
      const gesture = gestureRef.current;
      if (gesture.mode === "pinch") {
        const first = pointersRef.current.get(gesture.pointerIds[0]);
        const second = pointersRef.current.get(gesture.pointerIds[1]);
        if (!first || !second) {
          return;
        }
        const mid = {
          x: (first.x + second.x) / 2,
          y: (first.y + second.y) / 2,
        };
        const nextDistance = distance(first, second);
        layoutModeRef.current = "free";
        viewportRef.current = pinchViewport(
          viewportRef.current,
          { x: gesture.lastMidX, y: gesture.lastMidY },
          mid,
          gesture.lastDistance,
          nextDistance,
          viewSizeRef.current,
        );
        gestureRef.current = {
          ...gesture,
          lastMidX: mid.x,
          lastMidY: mid.y,
          lastDistance: nextDistance,
        };
        paint(canvas);
        return;
      }
      if (gesture.mode === "pan" && gesture.pointerId === event.pointerId) {
        layoutModeRef.current = "free";
        viewportRef.current = panBy(
          viewportRef.current,
          screen.x - gesture.lastX,
          screen.y - gesture.lastY,
          viewSizeRef.current,
        );
        gestureRef.current = {
          ...gesture,
          lastX: screen.x,
          lastY: screen.y,
        };
        paint(canvas);
        return;
      }
      const stroke = currentStrokeRef.current;
      if (!stroke || gesture.mode !== "draw" || gesture.pointerId !== event.pointerId) {
        return;
      }
      const point = sheetPoint(event);
      if (!isOnSheet(point)) {
        return;
      }
      stroke.points.push(point);
      paint(canvas);
    }

    function endPointer(event: ReactPointerEvent<HTMLCanvasElement>) {
      const canvas = canvasRef.current;
      pointersRef.current.delete(event.pointerId);
      if (captureSupportedRef.current) {
        try {
          if (canvas?.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
          }
        } catch {
          captureSupportedRef.current = false;
        }
      }
      const gesture = gestureRef.current;
      if (gesture.mode === "draw" && gesture.pointerId === event.pointerId) {
        const stroke = currentStrokeRef.current;
        if (stroke) {
          strokesRef.current = [...strokesRef.current, stroke];
          setStrokeCount(strokesRef.current.length);
        }
        currentStrokeRef.current = null;
        gestureRef.current = idleGesture;
      } else if (
        (gesture.mode === "pan" && gesture.pointerId === event.pointerId) ||
        (gesture.mode === "pinch" &&
          (gesture.pointerIds[0] === event.pointerId ||
            gesture.pointerIds[1] === event.pointerId))
      ) {
        gestureRef.current = idleGesture;
      }
      if (canvas) {
        paint(canvas);
      }
    }

    function undo() {
      const canvas = canvasRef.current;
      if (!canvas || strokesRef.current.length === 0) {
        return;
      }
      strokesRef.current = strokesRef.current.slice(0, -1);
      setStrokeCount(strokesRef.current.length);
      paint(canvas);
    }

    function clear() {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      strokesRef.current = [];
      currentStrokeRef.current = null;
      setStrokeCount(0);
      setOverflowOpen(false);
      paint(canvas);
    }

    function choosePen(color: PenColor) {
      setPenColor(color);
      setTool("pen");
      setHandTool(false);
      handToolRef.current = false;
    }

    function fitPage() {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      layoutModeRef.current = "fit";
      viewportRef.current = fitViewport(viewSizeRef.current, SHEET_SIZE);
      setOverflowOpen(false);
      paint(canvas);
    }

    function toggleHand() {
      const next = !handToolRef.current;
      handToolRef.current = next;
      setHandTool(next);
    }

    return (
      <div
        className={`flex min-h-0 min-w-0 flex-1 flex-col ${compactToolbar ? "gap-2" : "gap-3"}`}
      >
        <div
          className={`flex items-center ${compactToolbar ? "flex-nowrap gap-1" : "flex-wrap gap-2"}`}
          role="toolbar"
          aria-label="計算紙工具"
          data-testid="scratchpad-toolbar"
        >
          <div
            className={
              compactToolbar
                ? "flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
                : "contents"
            }
          >
          {leadingToolbar}
          <ToolButton
            label="畫筆"
            pressed={tool === "pen" && !handTool}
            onClick={() => {
              setTool("pen");
              setHandTool(false);
              handToolRef.current = false;
            }}
          >
            <PenIcon />
          </ToolButton>
          <ToolButton
            label="橡皮擦"
            pressed={tool === "eraser" && !handTool}
            onClick={() => {
              setTool("eraser");
              setHandTool(false);
              handToolRef.current = false;
            }}
          >
            <EraserIcon />
          </ToolButton>
          <ToolButton label="復原" onClick={undo}>
            <UndoIcon />
          </ToolButton>
          {compactToolbar ? null : (
            <ToolButton label="清除" onClick={clear}>
              <ClearIcon />
            </ToolButton>
          )}
          <button
            type="button"
            aria-label="✋ 抓手"
            title="✋ 抓手"
            aria-pressed={handTool}
            onClick={toggleHand}
            className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border text-sm ${
              compactToolbar ? "px-1" : "px-2"
            } ${
              handTool
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            {compactToolbar ? "✋" : "✋ 抓手"}
          </button>
          {compactToolbar ? null : (
            <>
              <button
                type="button"
                aria-label="適合畫面"
                title="適合畫面"
                onClick={fitPage}
                className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 text-sm"
              >
                適合畫面
              </button>
              <p
                className="inline-flex h-11 min-w-11 shrink-0 items-center px-1 text-sm"
                data-testid="scratchpad-zoom"
              >
                {zoomPercent}%
              </p>
              <div className="ml-1 hidden items-center gap-2 md:flex">
                <PenColorButtons
                  penColor={penColor}
                  tool={tool}
                  onChoose={choosePen}
                />
              </div>
            </>
          )}
          </div>
          {compactToolbar ? (
            <div className="relative shrink-0">
              <button
                type="button"
                aria-label="⋯"
                title="⋯"
                aria-expanded={overflowOpen}
                aria-haspopup="menu"
                onClick={() => setOverflowOpen((open) => !open)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-lg"
              >
                ⋯
              </button>
              {overflowOpen ? (
                <div
                  role="menu"
                  aria-label="更多計算紙工具"
                  className="absolute top-12 right-0 z-30 flex min-w-36 flex-col gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-label="清除"
                    title="清除"
                    onClick={clear}
                    className="inline-flex min-h-11 items-center rounded-[6px] px-3 text-sm"
                  >
                    清除
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    aria-label="適合畫面"
                    title="適合畫面"
                    onClick={fitPage}
                    className="inline-flex min-h-11 items-center rounded-[6px] px-3 text-sm"
                  >
                    適合畫面
                  </button>
                  {onAddPage ? (
                    <button
                      type="button"
                      role="menuitem"
                      aria-label="新增計算紙頁"
                      title="新增計算紙頁"
                      disabled={!canAddPage}
                      onClick={() => {
                        onAddPage();
                        setOverflowOpen(false);
                      }}
                      className="inline-flex min-h-11 items-center rounded-[6px] px-3 text-sm disabled:opacity-40"
                    >
                      新增計算紙頁
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-[10px] border border-[var(--border)]">
          <canvas
            ref={canvasRef}
            className="block h-full w-full touch-none"
            aria-label="手寫計算紙"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
          />
          <div className="absolute top-2 right-2 z-10 flex flex-col gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 md:hidden">
            <PenColorButtons
              penColor={penColor}
              tool={tool}
              onChoose={choosePen}
            />
          </div>
        </div>
      </div>
    );
  },
);

function PenColorButtons({
  penColor,
  tool,
  onChoose,
}: {
  penColor: PenColor;
  tool: Tool;
  onChoose: (color: PenColor) => void;
}) {
  return (
    <>
      {PEN_SWATCHES.map((swatch) => {
        const selected = tool === "pen" && penColor === swatch.color;
        return (
          <button
            key={swatch.color}
            type="button"
            aria-label={swatch.label}
            title={swatch.label}
            aria-pressed={selected}
            onClick={() => onChoose(swatch.color)}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-[6px] border ${
              selected
                ? "border-[var(--ink)] bg-[var(--surface)] ring-2 ring-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            <span
              aria-hidden="true"
              className="h-5 w-5 rounded-full"
              style={{ backgroundColor: swatch.color }}
            />
          </button>
        );
      })}
    </>
  );
}

function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border ${
        pressed
          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
      }`}
    >
      {children}
    </button>
  );
}

function redrawViewport(
  canvas: HTMLCanvasElement,
  strokes: Stroke[],
  current: Stroke | null,
  viewport: Viewport,
) {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.fillStyle = GROUND_COLOR;
  context.fillRect(0, 0, width, height);
  context.save();
  context.beginPath();
  context.rect(
    viewport.offsetX,
    viewport.offsetY,
    SHEET_WIDTH * viewport.scale,
    SHEET_HEIGHT * viewport.scale,
  );
  context.clip();
  context.fillStyle = PAPER_COLOR;
  context.fillRect(
    viewport.offsetX,
    viewport.offsetY,
    SHEET_WIDTH * viewport.scale,
    SHEET_HEIGHT * viewport.scale,
  );
  drawSheetChrome(context, viewport);
  context.fillStyle = DOT_COLOR;
  const startX = Math.max(0, Math.floor((-viewport.offsetX) / viewport.scale / DOT_SPACING) * DOT_SPACING);
  const startY = Math.max(0, Math.floor((-viewport.offsetY) / viewport.scale / DOT_SPACING) * DOT_SPACING);
  const dotRadius = Math.max(DOT_RADIUS, DOT_RADIUS * viewport.scale);
  for (let x = startX; x < SHEET_WIDTH; x += DOT_SPACING) {
    for (let y = startY; y < SHEET_HEIGHT; y += DOT_SPACING) {
      const screenX = x * viewport.scale + viewport.offsetX;
      const screenY = y * viewport.scale + viewport.offsetY;
      if (screenX < -4 || screenY < -4 || screenX > width + 4 || screenY > height + 4) {
        continue;
      }
      context.beginPath();
      context.arc(screenX, screenY, dotRadius, 0, Math.PI * 2);
      context.fill();
    }
  }
  const visible = current ? [...strokes, current] : strokes;
  for (const stroke of visible) {
    drawStroke(context, stroke, viewport);
  }
  context.restore();
}

function drawStroke(
  context: CanvasRenderingContext2D,
  stroke: Stroke,
  viewport: Viewport,
) {
  if (stroke.points.length === 0) {
    return;
  }
  context.lineCap = "round";
  context.lineJoin = "round";
  context.globalCompositeOperation = "source-over";
  if (stroke.tool === "eraser") {
    context.strokeStyle = PAPER_COLOR;
    context.lineWidth = Math.max(ERASER_WIDTH, ERASER_WIDTH * viewport.scale);
  } else {
    context.strokeStyle = stroke.color;
    context.lineWidth = Math.max(PEN_WIDTH, PEN_WIDTH * viewport.scale);
  }
  context.beginPath();
  const first = stroke.points[0];
  if (!first) {
    return;
  }
  context.moveTo(
    first.x * viewport.scale + viewport.offsetX,
    first.y * viewport.scale + viewport.offsetY,
  );
  for (let index = 1; index < stroke.points.length; index += 1) {
    const point = stroke.points[index];
    if (!point) {
      continue;
    }
    context.lineTo(
      point.x * viewport.scale + viewport.offsetX,
      point.y * viewport.scale + viewport.offsetY,
    );
  }
  context.stroke();
}

function exportSheetPng(strokes: Stroke[]): string {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET_WIDTH;
  canvas.height = SHEET_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) {
    return "";
  }
  const viewport: Viewport = { scale: 1, offsetX: 0, offsetY: 0 };
  context.fillStyle = PAPER_COLOR;
  context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);
  drawSheetChrome(context, viewport);
  context.fillStyle = DOT_COLOR;
  for (let x = 0; x < SHEET_WIDTH; x += DOT_SPACING) {
    for (let y = 0; y < SHEET_HEIGHT; y += DOT_SPACING) {
      context.beginPath();
      context.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
      context.fill();
    }
  }
  for (const stroke of strokes) {
    drawStroke(context, stroke, viewport);
  }
  return canvas.toDataURL("image/png");
}

function drawSheetChrome(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
) {
  const scale = viewport.scale;
  context.save();
  context.strokeStyle = MARGIN_COLOR;
  context.lineWidth = Math.max(1, scale);
  context.setLineDash([4 * scale, 4 * scale]);
  context.beginPath();
  context.moveTo(
    MARGIN_X * scale + viewport.offsetX,
    viewport.offsetY,
  );
  context.lineTo(
    MARGIN_X * scale + viewport.offsetX,
    SHEET_HEIGHT * scale + viewport.offsetY,
  );
  context.stroke();
  context.setLineDash([]);
  for (
    let y = BINDING_START_Y;
    y < SHEET_HEIGHT - BINDING_START_Y;
    y += BINDING_GAP
  ) {
    const screenX = BINDING_X * scale + viewport.offsetX;
    const screenY = y * scale + viewport.offsetY;
    context.beginPath();
    context.fillStyle = BINDING_COLOR;
    context.arc(screenX, screenY, BINDING_OUTER_RADIUS * scale, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.fillStyle = PAPER_COLOR;
    context.arc(screenX, screenY, BINDING_INNER_RADIUS * scale, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function isOnSheet(point: Point): boolean {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x <= SHEET_WIDTH &&
    point.y <= SHEET_HEIGHT
  );
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function PenIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20l4.2-1.1L19 8.1 15.9 5 5.1 15.8 4 20z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M13.8 7.1l3.1 3.1" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 15.5L14.2 6.8a1.6 1.6 0 012.3-.1l2.8 2.5a1.6 1.6 0 01.1 2.3L12.4 20H8.2L7 18.6a1.8 1.8 0 010-3.1z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M4.5 20.2h15" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8 8H4V4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.6 8.4A8 8 0 1112 20"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 7h14M9 7V5h6v2M8 7l.8 12h6.4L16 7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
