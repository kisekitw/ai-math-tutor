"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

export type CanvasPoint = { x: number; y: number };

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

type Point = CanvasPoint;

type Stroke = CanvasStroke;

const DEFAULT_PEN_COLOR: PenColor = "#262320";
const PAPER_COLOR = "#fffdf9";
const DOT_COLOR = "#ddd3c2";
const DOT_SPACING = 20;

const PEN_SWATCHES: { color: PenColor; label: string }[] = [
  { color: "#262320", label: "黑色筆" },
  { color: "#1b6b63", label: "藍綠筆" },
  { color: "#e05a3a", label: "珊瑚紅筆" },
];

export const HandwritingCanvas = forwardRef<HandwritingCanvasHandle>(
  function HandwritingCanvas(_props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const currentStrokeRef = useRef<Stroke | null>(null);
    const [tool, setTool] = useState<Tool>("pen");
    const [penColor, setPenColor] = useState<PenColor>(DEFAULT_PEN_COLOR);
    const [, setStrokeCount] = useState(0);

    useImperativeHandle(ref, () => ({
      exportPngDataUrl: () => {
        const canvas = canvasRef.current;
        if (!canvas) {
          return "";
        }
        return canvas.toDataURL("image/png");
      },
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
        setStrokeCount(strokesRef.current.length);
        if (canvas) {
          redraw(canvas, strokesRef.current);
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
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        redraw(canvas, strokesRef.current);
      };

      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(canvas.parentElement ?? canvas);
      return () => observer.disconnect();
    }, []);

    function pointerPosition(event: ReactPointerEvent<HTMLCanvasElement>): Point {
      const canvas = canvasRef.current;
      if (!canvas) {
        return { x: 0, y: 0 };
      }
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);
      return {
        x: (event.clientX - rect.left) / width,
        y: (event.clientY - rect.top) / height,
      };
    }

    function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
      event.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      canvas.setPointerCapture(event.pointerId);
      currentStrokeRef.current =
        tool === "eraser"
          ? { tool: "eraser", points: [pointerPosition(event)] }
          : { tool: "pen", color: penColor, points: [pointerPosition(event)] };
    }

    function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
      const stroke = currentStrokeRef.current;
      const canvas = canvasRef.current;
      if (!stroke || !canvas) {
        return;
      }
      stroke.points.push(pointerPosition(event));
      redraw(canvas, [...strokesRef.current, stroke]);
    }

    function endStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
      const stroke = currentStrokeRef.current;
      const canvas = canvasRef.current;
      if (!stroke || !canvas) {
        return;
      }
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      strokesRef.current = [...strokesRef.current, stroke];
      currentStrokeRef.current = null;
      setStrokeCount(strokesRef.current.length);
      redraw(canvas, strokesRef.current);
    }

    function undo() {
      const canvas = canvasRef.current;
      if (!canvas || strokesRef.current.length === 0) {
        return;
      }
      strokesRef.current = strokesRef.current.slice(0, -1);
      setStrokeCount(strokesRef.current.length);
      redraw(canvas, strokesRef.current);
    }

    function clear() {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      strokesRef.current = [];
      currentStrokeRef.current = null;
      setStrokeCount(0);
      redraw(canvas, []);
    }

    function choosePen(color: PenColor) {
      setPenColor(color);
      setTool("pen");
    }

    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div
          className="flex flex-nowrap items-center gap-2"
          role="toolbar"
          aria-label="計算紙工具"
        >
          <ToolButton
            label="畫筆"
            pressed={tool === "pen"}
            onClick={() => setTool("pen")}
          >
            <PenIcon />
          </ToolButton>
          <ToolButton
            label="橡皮擦"
            pressed={tool === "eraser"}
            onClick={() => setTool("eraser")}
          >
            <EraserIcon />
          </ToolButton>
          <ToolButton label="復原" onClick={undo}>
            <UndoIcon />
          </ToolButton>
          <ToolButton label="清除" onClick={clear}>
            <ClearIcon />
          </ToolButton>
          <div className="ml-1 hidden items-center gap-2 md:flex">
            <PenColorButtons
              penColor={penColor}
              tool={tool}
              onChoose={choosePen}
            />
          </div>
        </div>
        <div className="paper-dots notebook-pad relative min-h-[160px] min-w-0 flex-1 overflow-hidden rounded-[10px] border border-[var(--border)]">
          <canvas
            ref={canvasRef}
            className="block h-full w-full touch-none"
            aria-label="手寫計算紙"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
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

function redraw(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.fillStyle = PAPER_COLOR;
  context.fillRect(0, 0, width, height);
  context.fillStyle = DOT_COLOR;
  for (let x = 10; x < width; x += DOT_SPACING) {
    for (let y = 10; y < height; y += DOT_SPACING) {
      context.beginPath();
      context.arc(x, y, 1.1, 0, Math.PI * 2);
      context.fill();
    }
  }

  for (const stroke of strokes) {
    drawStroke(context, stroke);
  }
}

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  if (stroke.points.length === 0) {
    return;
  }
  const canvas = context.canvas;
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.globalCompositeOperation = "source-over";
  if (stroke.tool === "eraser") {
    context.strokeStyle = PAPER_COLOR;
    context.lineWidth = 18;
  } else {
    context.strokeStyle = stroke.color;
    context.lineWidth = 2.4;
  }

  context.beginPath();
  context.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
  for (let index = 1; index < stroke.points.length; index += 1) {
    context.lineTo(stroke.points[index].x * width, stroke.points[index].y * height);
  }
  context.stroke();
  context.globalCompositeOperation = "source-over";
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
