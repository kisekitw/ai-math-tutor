"use client";

import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  HandwritingCanvas,
  type HandwritingCanvasHandle,
} from "@/components/HandwritingCanvas";
import { formatTutorTurnText } from "@/lib/tutor/prompts";
import {
  initialWorkspaceState,
  outcomeLabel,
  workspaceReducer,
} from "@/lib/tutor/reducer";
import {
  IMAGE_MIME_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  MAX_IMAGE_BYTES,
  isImageMimeType,
  parseProblemAsset,
  parseSocraticGuidance,
} from "@/lib/tutor/schema";
import type { ProblemAsset, ProblemOutcome, TutorTurn } from "@/lib/tutor/types";

const QUICK_CHIPS = ["給我提示", "舉個例子", "這題不想了"] as const;

type MobileTab = "paper" | "chat";

export function TutorWorkspace() {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspaceState);
  const [problemOpen, setProblemOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("paper");
  const canvasRef = useRef<HandwritingCanvasHandle | null>(null);
  const cameraInputId = useId();
  const fileInputId = useId();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const guideAbortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollerRef = useRef<HTMLDivElement | null>(null);

  function resetLocalUi() {
    setProblemOpen(false);
    setDraft("");
    setMobileTab("paper");
  }

  function beginNewSession() {
    guideAbortRef.current?.abort();
    guideAbortRef.current = null;
    sessionIdRef.current = null;
    resetLocalUi();
  }

  const turnCount = state.phase === "ready" ? state.turns.length : 0;
  const pending = state.phase === "ready" ? state.pending : false;

  useEffect(() => {
    const scroller = chatScrollerRef.current;
    if (!scroller) {
      return;
    }
    scroller.scrollTop = scroller.scrollHeight;
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [turnCount, pending, problemOpen, mobileTab]);

  useEffect(() => {
    const scroller = chatScrollerRef.current;
    if (!scroller) {
      return;
    }
    const observer = new ResizeObserver(() => {
      const distanceFromBottom =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      if (distanceFromBottom <= 48) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [state.phase]);

  async function importFile(file: File) {
    const mimeType = normalizeMimeType(file.type);
    if (!mimeType) {
      dispatch({ type: "import_failed", error: IMAGE_MIME_MESSAGE });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      dispatch({ type: "import_failed", error: IMAGE_TOO_LARGE_MESSAGE });
      return;
    }

    const imageDataUrl = await readFileAsDataUrl(file);
    dispatch({ type: "import_started", previewUrl: imageDataUrl });

    try {
      const response = await fetch("/api/problem/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl, mimeType }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        dispatch({
          type: "import_failed",
          error: readError(payload, "題目匯入失敗，請再試一次。"),
        });
        return;
      }
      if (!isRecord(payload)) {
        dispatch({ type: "import_failed", error: "題目匯入失敗，請再試一次。" });
        return;
      }
      const problem = parseProblemAsset(payload.problem);
      if (!problem.ok) {
        dispatch({ type: "import_failed", error: problem.error });
        return;
      }
      const sessionId = crypto.randomUUID();
      sessionIdRef.current = sessionId;
      resetLocalUi();
      dispatch({
        type: "import_succeeded",
        problem: problem.value,
        sessionId,
      });
    } catch {
      dispatch({ type: "import_failed", error: "題目匯入失敗，請再試一次。" });
    }
  }

  async function sendGuide(studentText: string, includeCanvas: boolean) {
    if (state.phase !== "ready" || state.pending) {
      return;
    }

    const canvasSnapshotDataUrl = includeCanvas
      ? canvasRef.current?.exportPngDataUrl()
      : undefined;
    const text = studentText.trim();
    if (!text && !canvasSnapshotDataUrl) {
      dispatch({
        type: "request_failed",
        error: "請先寫下算式，或輸入想問老師的話。",
      });
      return;
    }

    const studentTurn: TutorTurn = {
      id: crypto.randomUUID(),
      role: "student",
      text: text || "我把計算紙上的步驟送給老師看。",
      canvasSnapshotDataUrl,
      createdAt: new Date().toISOString(),
    };
    dispatch({ type: "student_turn_added", turn: studentTurn });
    setDraft("");
    setMobileTab("chat");

    const sessionId = state.sessionId;
    guideAbortRef.current?.abort();
    const abort = new AbortController();
    guideAbortRef.current = abort;

    try {
      const response = await fetch("/api/tutor/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.signal,
        body: JSON.stringify({
          problem: state.problem,
          turns: state.turns,
          studentText: studentTurn.text,
          canvasSnapshotDataUrl,
        }),
      });
      if (sessionIdRef.current !== sessionId) {
        return;
      }
      const payload: unknown = await response.json();
      if (sessionIdRef.current !== sessionId) {
        return;
      }
      if (!response.ok) {
        dispatch({
          type: "request_failed",
          error: readError(payload, "家教引導失敗，請再試一次。"),
        });
        return;
      }
      if (!isRecord(payload)) {
        dispatch({
          type: "request_failed",
          error: "家教引導失敗，請再試一次。",
        });
        return;
      }
      const guidance = parseSocraticGuidance(payload.guidance);
      if (!guidance.ok) {
        dispatch({ type: "request_failed", error: guidance.error });
        return;
      }
      const tutorTurn: TutorTurn = {
        id: crypto.randomUUID(),
        role: "tutor",
        text: formatTutorTurnText(guidance.value),
        guidance: guidance.value,
        createdAt: new Date().toISOString(),
      };
      dispatch({ type: "tutor_turn_added", turn: tutorTurn });
    } catch {
      if (abort.signal.aborted || sessionIdRef.current !== sessionId) {
        return;
      }
      dispatch({ type: "request_failed", error: "家教引導失敗，請再試一次。" });
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void importFile(file);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) {
      void importFile(file);
    }
  }

  const ready = state.phase === "ready" ? state : null;

  return (
    <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-[var(--ground)] text-[var(--ink)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="flex min-h-14 w-full min-w-0 flex-wrap items-center gap-2 px-4 py-2 md:px-5">
          <h1 className="order-1 mr-auto text-base font-medium text-[var(--accent)]">
            AI 數學家教
          </h1>
          {ready ? (
            <>
              <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-2 md:order-2 md:ml-auto md:w-auto">
                <span className="topic-sticker px-2.5 py-1 text-sm">
                  {ready.problem.topic}
                </span>
                <OutcomeBadge outcome={ready.outcome} />
              </div>
              <button
                type="button"
                onClick={() => {
                  beginNewSession();
                  dispatch({ type: "reset" });
                }}
                className="order-2 inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm md:order-3"
              >
                換題目
              </button>
            </>
          ) : null}
        </div>
      </header>

      {state.phase === "empty" || state.phase === "importing" ? (
        <main className="flex flex-1 items-center justify-center px-4 py-8">
          <div
            className="washi-upload w-full max-w-lg rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-6 py-8 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
          >
            <h2 className="text-2xl font-medium">拍下或上傳數學題</h2>
            <p className="mt-3 text-[var(--ink-soft)]">
              支援 JPG、PNG，最大 5MB
            </p>
            {state.phase === "importing" ? (
              <p className="mt-6 text-[var(--accent)]">正在辨識題目…</p>
            ) : null}
            {state.phase === "empty" && state.error ? (
              <p className="mt-4 text-[var(--bad)]" role="alert">
                {state.error}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)]"
                onClick={() => cameraInputRef.current?.click()}
              >
                拍照
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
                onClick={() => fileInputRef.current?.click()}
              >
                選擇圖片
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
      ) : (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {ready ? (
            <ProblemBar
              problem={ready.problem}
              open={problemOpen}
              onToggle={() => setProblemOpen((open) => !open)}
            />
          ) : null}
          <div className="flex gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 md:hidden">
            <TabButton
              selected={mobileTab === "paper"}
              onClick={() => setMobileTab("paper")}
            >
              計算紙
            </TabButton>
            <TabButton
              selected={mobileTab === "chat"}
              onClick={() => setMobileTab("chat")}
            >
              家教對話
            </TabButton>
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
            <section
              className={`min-h-0 min-w-0 flex-col border-[var(--border)] md:flex md:w-[55%] md:border-r ${
                mobileTab === "paper" ? "flex flex-1" : "hidden md:flex"
              }`}
            >
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-4">
                <HandwritingCanvas ref={canvasRef} />
                <button
                  type="button"
                  disabled={ready?.pending}
                  onClick={() => void sendGuide("", true)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  送出算式給老師
                </button>
              </div>
            </section>

            <section
              className={`washi-pane min-h-0 min-w-0 flex-col bg-[var(--surface)] md:flex md:w-[45%] ${
                mobileTab === "chat" ? "flex flex-1" : "hidden md:flex"
              }`}
            >
              <div className="border-b border-[var(--border)] px-4 py-3">
                <h2 className="text-base font-medium">AI 家教</h2>
              </div>
              <div
                ref={chatScrollerRef}
                data-testid="chat-scroller"
                className="lined-paper flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
              >
                {ready && ready.turns.length === 0 ? (
                  <p className="text-sm leading-6 text-[var(--ink-soft)]">
                    先在計算紙寫下步驟，再送給老師。老師會先肯定你做對的地方，再問你一個問題。
                  </p>
                ) : null}
                {ready?.turns.map((turn) => (
                  <article
                    key={turn.id}
                    className={`max-w-[95%] rounded-[10px] px-3 py-2 text-sm leading-6 ${
                      turn.role === "tutor"
                        ? "border border-[var(--border)] bg-[var(--accent-soft)] text-[var(--ink)]"
                        : "ml-auto border border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    <TutorTurnBody turn={turn} />
                  </article>
                ))}
                {ready?.pending ? (
                  <p className="text-sm text-[var(--ink-soft)]">老師正在看你的步驟…</p>
                ) : null}
                {ready?.error ? (
                  <p className="text-sm text-[var(--bad)]" role="alert">
                    {ready.error}
                  </p>
                ) : null}
                <div ref={chatEndRef} />
              </div>
              <div className="border-t border-[var(--border)] px-4 py-3">
                <div className="mb-3 flex flex-wrap gap-2">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={ready?.pending}
                      onClick={() => void sendGuide(chip, false)}
                      className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <form
                  className="flex min-w-0 gap-2"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    void sendGuide(draft, false);
                  }}
                >
                  <label className="sr-only" htmlFor="tutor-draft">
                    想問老師的話
                  </label>
                  <input
                    id="tutor-draft"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-[6px] border border-[var(--border)] px-3"
                    placeholder="輸入你的想法"
                  />
                  <button
                    type="submit"
                    disabled={ready?.pending}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                  >
                    送出
                  </button>
                </form>
              </div>
            </section>
          </div>
        </main>
      )}
    </div>
  );
}

function ProblemBar({
  problem,
  open,
  onToggle,
}: {
  problem: ProblemAsset;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="washi-bar border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 items-center rounded-[6px] px-2 text-sm text-[var(--accent)]"
          onClick={onToggle}
        >
          {open ? "收合題目" : "展開題目"}
        </button>
        {open ? null : (
          <p
            className="min-w-0 flex-1 truncate text-sm text-[var(--ink)]"
            data-testid="problem-preview"
          >
            {problem.extractedText}
          </p>
        )}
      </div>
      {open ? (
        <div className="mt-2 flex min-w-0 flex-col gap-3 pb-2">
          <Image
            src={problem.imageDataUrl}
            alt="匯入的數學題"
            width={960}
            height={540}
            unoptimized
            className="max-h-36 w-full rounded-[10px] border border-[var(--border)] object-contain md:max-h-48"
          />
          <p className="text-sm leading-6">
            <span className="highlight-swipe">{problem.extractedText}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

function TabButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-[6px] px-3 text-sm ${
        selected
          ? "bg-[var(--accent)] text-white"
          : "border border-[var(--border)] bg-[var(--surface)]"
      }`}
    >
      {children}
    </button>
  );
}

function OutcomeBadge({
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

function TutorTurnBody({ turn }: { turn: TutorTurn }) {
  if (turn.role !== "tutor" || !turn.guidance) {
    return <p className="whitespace-pre-wrap">{turn.text}</p>;
  }

  const observation = turn.guidance.observation.trim();
  const hintQuestion = turn.guidance.hintQuestion.trim();
  const nextMicroStep = turn.guidance.nextMicroStep.trim();
  const showNext =
    nextMicroStep.length > 0 &&
    nextMicroStep !== observation &&
    nextMicroStep !== hintQuestion;

  return (
    <div className="whitespace-pre-wrap">
      {observation ? <p>{observation}</p> : null}
      {hintQuestion ? (
        <p className={observation ? "mt-2" : ""}>
          <span className="highlight-swipe">{hintQuestion}</span>
        </p>
      ) : null}
      {showNext ? <p className="mt-2">{nextMicroStep}</p> : null}
    </div>
  );
}

function normalizeMimeType(mimeType: string) {
  if (mimeType === "image/jpg") {
    return "image/jpeg";
  }
  return isImageMimeType(mimeType) ? mimeType : null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("read failed"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

function readError(payload: unknown, fallback: string): string {
  if (isRecord(payload) && typeof payload.error === "string") {
    return payload.error;
  }
  return fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
