"use client";

import {
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { moveCropRect, resizeCropRect } from "../domain/crop";
import { sourceKindLabel } from "@/features/learning-center";
import type {
  CropCorner,
  CropRect,
  ProblemSourceKind,
} from "@/features/shared/domain";

const CORNERS: { corner: CropCorner; label: string }[] = [
  { corner: "nw", label: "調整左上角" },
  { corner: "ne", label: "調整右上角" },
  { corner: "sw", label: "調整左下角" },
  { corner: "se", label: "調整右下角" },
];

type DragState =
  | {
      kind: "move";
      pointerId: number;
      startX: number;
      startY: number;
      startRect: CropRect;
    }
  | {
      kind: "resize";
      corner: CropCorner;
      pointerId: number;
      startX: number;
      startY: number;
      startRect: CropRect;
    };

export function ImageCropper({
  imageDataUrl,
  cropRect,
  sourceKind,
  onCropRectChange,
  onSourceKindChange,
  onConfirm,
  onUseFullImage,
  onCancel,
  batchPhotos,
  selectedPhotoIndex,
  pendingRegionCount,
  onSelectPhoto,
  onContinueCrop,
  onFinishJoined,
}: {
  imageDataUrl: string;
  cropRect: CropRect;
  sourceKind: ProblemSourceKind;
  onCropRectChange: (rect: CropRect) => void;
  onSourceKindChange: (kind: ProblemSourceKind) => void;
  onConfirm: () => void;
  onUseFullImage: () => void;
  onCancel: () => void;
  batchPhotos?: Array<{ id: string; imageDataUrl: string }>;
  selectedPhotoIndex?: number;
  pendingRegionCount?: number;
  onSelectPhoto?: (index: number) => void;
  onContinueCrop?: () => void;
  onFinishJoined?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  function stageSize() {
    const stage = stageRef.current;
    if (!stage) {
      return { width: 1, height: 1 };
    }
    const rect = stage.getBoundingClientRect();
    return {
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    };
  }

  function beginDrag(
    event: ReactPointerEvent<HTMLElement>,
    next: DragState,
  ) {
    event.preventDefault();
    event.stopPropagation();
    stageRef.current?.setPointerCapture(event.pointerId);
    dragRef.current = next;
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const size = stageSize();
    const dx = (event.clientX - drag.startX) / size.width;
    const dy = (event.clientY - drag.startY) / size.height;
    if (drag.kind === "move") {
      onCropRectChange(moveCropRect(drag.startRect, dx, dy));
      return;
    }
    onCropRectChange(resizeCropRect(drag.startRect, drag.corner, dx, dy));
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (stageRef.current?.hasPointerCapture(event.pointerId)) {
      stageRef.current.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  }

  return (
    <main
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-4"
      data-testid="image-cropper"
    >
      <div className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col gap-4">
        <div>
          <h2 className="text-2xl font-medium">框選這一題</h2>
          <p className="mt-2 text-[var(--ink-soft)]">
            拖曳方框，只留下要問老師的那一題。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["homework", "exam"] as const).map((kind) => {
            const selected = sourceKind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={selected}
                onClick={() => onSourceKindChange(kind)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] px-4 text-sm ${
                  selected
                    ? "bg-[var(--accent)] text-white"
                    : "border border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                {sourceKindLabel(kind)}
              </button>
            );
          })}
        </div>

        {batchPhotos && batchPhotos.length > 1 ? (
          <div
            className="flex flex-wrap gap-2"
            data-testid="crop-photo-switcher"
          >
            {batchPhotos.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                data-testid={`crop-photo-${index + 1}`}
                aria-pressed={selectedPhotoIndex === index}
                onClick={() => onSelectPhoto?.(index)}
                className={`overflow-hidden rounded-[6px] border ${
                  selectedPhotoIndex === index
                    ? "border-[var(--accent)]"
                    : "border-[var(--border)]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.imageDataUrl}
                  alt={`框選照片 ${index + 1}`}
                  className="h-16 w-16 object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <div
            ref={stageRef}
            className="relative max-h-full max-w-full touch-none"
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageDataUrl}
              alt="待框選的題目圖片"
              className="block max-h-[48dvh] w-auto max-w-full select-none md:max-h-[56dvh]"
              draggable={false}
            />
            <div
              className="absolute border-2 border-[var(--accent)] bg-[rgb(27_107_99_/_0.12)]"
              style={{
                left: `${cropRect.x * 100}%`,
                top: `${cropRect.y * 100}%`,
                width: `${cropRect.width * 100}%`,
                height: `${cropRect.height * 100}%`,
              }}
              onPointerDown={(event) =>
                beginDrag(event, {
                  kind: "move",
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  startRect: cropRect,
                })
              }
            >
              {CORNERS.map(({ corner, label }) => (
                <button
                  key={corner}
                  type="button"
                  aria-label={label}
                  title={label}
                  data-testid={`crop-handle-${corner}`}
                  className="absolute z-10 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--accent)] bg-[var(--surface)]"
                  style={handlePosition(corner)}
                  onPointerDown={(event) =>
                    beginDrag(event, {
                      kind: "resize",
                      corner,
                      pointerId: event.pointerId,
                      startX: event.clientX,
                      startY: event.clientY,
                      startRect: cropRect,
                    })
                  }
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)]"
          >
            框選這題並開始
          </button>
          {onContinueCrop ? (
            <button
              type="button"
              onClick={onContinueCrop}
              className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
            >
              ➕ 接續框選
            </button>
          ) : null}
          {onFinishJoined && (pendingRegionCount ?? 0) > 0 ? (
            <button
              type="button"
              onClick={onFinishJoined}
              className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
            >
              完成
            </button>
          ) : null}
          <button
            type="button"
            onClick={onUseFullImage}
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
          >
            直接用整張
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
          >
            取消
          </button>
        </div>
      </div>
    </main>
  );
}

function handlePosition(corner: CropCorner): {
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
} {
  switch (corner) {
    case "nw":
      return { left: "0%", top: "0%" };
    case "ne":
      return { left: "100%", top: "0%" };
    case "sw":
      return { left: "0%", top: "100%" };
    case "se":
      return { left: "100%", top: "100%" };
    default: {
      const exhaustive: never = corner;
      return exhaustive;
    }
  }
}
