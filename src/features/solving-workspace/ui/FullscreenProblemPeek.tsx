"use client";

import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Image from "next/image";
import type { ProblemAsset } from "@/features/shared/domain";
import {
  PROBLEM_PEEK_HOLD_MS,
  isProblemCardVisible,
  type FullscreenChrome,
  type ProblemPeekAction,
  type ProblemPeekState,
} from "../domain/problem-peek";

export function FullscreenProblemPeek({
  problem,
  chrome,
  state,
  dispatch,
}: {
  problem: ProblemAsset;
  chrome: FullscreenChrome;
  state: ProblemPeekState;
  dispatch: (action: ProblemPeekAction) => void;
}) {
  const holdTimerRef = useRef<number | null>(null);
  const holdStartedRef = useRef(false);
  const holdPointerIdRef = useRef<number | null>(null);
  const visible = isProblemCardVisible(state);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  function clearHoldTimer() {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  function endHold() {
    clearHoldTimer();
    holdPointerIdRef.current = null;
    if (holdStartedRef.current) {
      holdStartedRef.current = false;
      dispatch({ type: "peek_end" });
      return;
    }
    dispatch({ type: "toggle" });
  }

  function onPhonePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (holdPointerIdRef.current !== null) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    holdPointerIdRef.current = event.pointerId;
    holdStartedRef.current = false;
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      holdStartedRef.current = true;
      dispatch({ type: "peek_start" });
    }, PROBLEM_PEEK_HOLD_MS);
  }

  function onPhonePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (holdPointerIdRef.current !== event.pointerId) {
      return;
    }
    endHold();
  }

  function onPhonePointerCancel(event: ReactPointerEvent<HTMLButtonElement>) {
    if (holdPointerIdRef.current !== event.pointerId) {
      return;
    }
    clearHoldTimer();
    holdPointerIdRef.current = null;
    if (holdStartedRef.current) {
      holdStartedRef.current = false;
      dispatch({ type: "peek_end" });
    }
  }

  return (
    <>
      {chrome === "phone" ? (
        <button
          type="button"
          aria-label="📄 題目"
          title="📄 題目"
          aria-pressed={state.status === "open"}
          onPointerDown={onPhonePointerDown}
          onPointerUp={onPhonePointerUp}
          onPointerCancel={onPhonePointerCancel}
          onPointerLeave={(event) => {
            if (
              holdPointerIdRef.current === event.pointerId &&
              event.buttons === 0 &&
              !holdStartedRef.current
            ) {
              clearHoldTimer();
            }
          }}
          className="absolute right-3 bottom-3 z-40 flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-1 text-center leading-none shadow-md"
        >
          <span aria-hidden="true">📄</span>
          <span className="whitespace-nowrap">題目</span>
        </button>
      ) : null}
      {visible ? (
        <div
          className="absolute inset-0 z-30 touch-none"
          data-testid="fullscreen-problem-layer"
        >
          <button
            type="button"
            aria-label="關閉題目卡"
            className="absolute inset-0 bg-[rgb(38_35_32_/_0.28)]"
            onClick={() => dispatch({ type: "dismiss" })}
          />
          <div
            role="dialog"
            aria-label="題目卡"
            data-testid="fullscreen-problem-card"
            className={
              chrome === "phone"
                ? "absolute inset-x-3 top-[18%] z-10 flex h-[50%] min-h-0 flex-col overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg"
                : "absolute top-20 left-3 z-10 flex max-h-[70%] w-[min(28rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg"
            }
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Image
              src={problem.imageDataUrl}
              alt="全螢幕題目"
              width={960}
              height={540}
              unoptimized
              className="mx-auto max-h-full w-auto max-w-full flex-1 object-contain"
            />
            <p className="mt-2 max-h-20 overflow-y-auto text-sm leading-6">
              {problem.extractedText}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
