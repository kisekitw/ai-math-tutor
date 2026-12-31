"use client";

import type { ChangeEvent, DragEvent, RefObject } from "react";
import {
  outcomeLabel,
  sourceKindLabel,
  visibleSessions,
} from "../domain/sessions";
import type {
  ProblemOutcome,
  SavedProblemSession,
  SessionFilter,
} from "@/features/shared/domain";

const FILTERS: { id: SessionFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "homework", label: "作業" },
  { id: "exam", label: "試卷" },
];

export function LearningCenter({
  sessions,
  filter,
  error,
  storageWarning,
  cameraInputId,
  fileInputId,
  cameraInputRef,
  fileInputRef,
  onFilterChange,
  onOpenSession,
  onDeleteSession,
  onPickCamera,
  onPickFile,
  onPickPhone,
  onFileChange,
  onDrop,
}: {
  sessions: SavedProblemSession[];
  filter: SessionFilter;
  error?: string;
  storageWarning?: string;
  cameraInputId: string;
  fileInputId: string;
  cameraInputRef: RefObject<HTMLInputElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFilterChange: (filter: SessionFilter) => void;
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onPickCamera: () => void;
  onPickFile: () => void;
  onPickPhone: () => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}) {
  const visible = visibleSessions(sessions, filter);

  return (
    <main
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6"
      data-testid="learning-center"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div>
          <h2 className="text-2xl font-medium">學習中心</h2>
          <p className="mt-2 text-[var(--ink-soft)]">
            回到先前的題目，或再拍一題新的。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => {
            const selected = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onFilterChange(item.id)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] px-4 text-sm ${
                  selected
                    ? "bg-[var(--accent)] text-white"
                    : "border border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {error ? (
          <p className="text-[var(--bad)]" role="alert">
            {error}
          </p>
        ) : null}
        {storageWarning ? (
          <p className="text-[var(--star)]" role="status">
            {storageWarning}
          </p>
        ) : null}

        <ul className="flex flex-col gap-3">
          {visible.map((session) => (
            <li key={session.id}>
              <article className="washi-upload flex min-w-0 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3">
                <button
                  type="button"
                  onClick={() => onOpenSession(session.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-start gap-3 text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={session.problem.imageDataUrl}
                    alt=""
                    className="h-24 w-24 shrink-0 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] object-contain"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex min-h-7 items-center rounded-[4px] border border-[var(--border)] px-2 text-sm">
                        {sourceKindLabel(session.sourceKind)}
                      </span>
                      <span className="topic-sticker px-2.5 py-1 text-sm">
                        {session.problem.topic}
                      </span>
                      <OutcomeStamp outcome={session.outcome} />
                    </span>
                    <span className="line-clamp-2 text-sm leading-6">
                      {session.problem.extractedText}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] px-3 text-sm"
                >
                  刪除
                </button>
              </article>
            </li>
          ))}
        </ul>

        {visible.length === 0 ? (
          <p className="text-sm text-[var(--ink-soft)]">這個分類還沒有題目。</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)]"
            onClick={onPickCamera}
          >
            拍照
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
            onClick={onPickFile}
          >
            選擇圖片
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
            onClick={onPickPhone}
          >
            用手機拍照
          </button>
        </div>

        <input
          id={cameraInputId}
          ref={cameraInputRef}
          className="hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          capture="environment"
          onChange={onFileChange}
        />
        <input
          id={fileInputId}
          ref={fileInputRef}
          className="hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          data-testid="problem-file-input"
          onChange={onFileChange}
        />
      </div>
    </main>
  );
}

function OutcomeStamp({
  outcome,
}: {
  outcome: ProblemOutcome | "in_progress";
}) {
  const label = outcomeLabel(outcome);
  const tone =
    outcome === "correct" || outcome === "in_progress"
      ? "border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]"
      : outcome === "incorrect"
        ? "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]"
        : "border-[var(--star)] bg-[var(--star-soft)] text-[var(--star)]";

  return (
    <span className={`stamp-badge px-2.5 py-1 text-sm ${tone}`}>{label}</span>
  );
}
