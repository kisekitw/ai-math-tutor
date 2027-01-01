"use client";

import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  HandwritingCanvas,
  type CanvasStroke,
  type HandwritingCanvasHandle,
} from "./HandwritingCanvas";
import { FullscreenProblemPeek } from "./FullscreenProblemPeek";
import {
  ImageCropper,
  MISSING_CONTINUATION_MARK,
  appendMissingRegions,
  findStartedProblem,
  mergeProblemWithPrevious,
  splitProblemAt,
  stackCroppedRegions,
  type SplitProblem,
} from "@/features/problem-import";
import { LearningCenter } from "@/features/learning-center";
import {
  PhoneUploadDialog,
  type PhoneUploadBatch,
  type ReceivedPhonePhoto,
} from "@/features/phone-upload";
import { SettingsModal } from "@/features/tutor-settings";
import { cropImageToDataUrl } from "@/features/problem-import";
import type { CropRect } from "@/features/shared/domain";
import { formatTutorTurnText } from "../domain/prompts";
import { parseAvailableModelsResponse } from "../domain/schema";
import {
  SCRATCHPAD_PAGE_LIMIT_MESSAGE,
  addScratchpadPage,
  canAddScratchpadPage,
  createScratchpad,
  selectNonBlankSnapshots,
  switchScratchpadPage,
  updateScratchpadPage,
  type ScratchpadState,
} from "../domain/scratchpad";
import {
  formatElapsedSeconds,
  incrementElapsedSeconds,
} from "../domain/timer";
import {
  closedProblemPeek,
  fullscreenChromeForWidth,
  problemPeekReducer,
} from "../domain/problem-peek";
import {
  parseProblemAsset,
  parseSocraticGuidance,
} from "@/features/shared/domain";
import {
  TUTOR_PERSONAS,
  getPersonaOpeningGreeting,
  getTutorSettingsServerSnapshot,
  getTutorSettingsSnapshot,
  saveTutorSettings,
  subscribeTutorSettings,
} from "@/features/tutor-settings";
import {
  activeSession,
  initialWorkspaceState,
  workspaceReducer,
} from "../domain/reducer";
import {
  adjacentSessionId,
  outcomeLabel,
  sessionPosition,
} from "@/features/learning-center";
import {
  GUIDE_TEXT_REQUIRED_MESSAGE,
  IMAGE_MIME_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  MAX_IMAGE_BYTES,
  isImageMimeType,
} from "@/features/shared/domain";
import { loadSessions, saveSessions } from "@/features/learning-center";
import type {
  ImageMimeType,
  ModelOption,
  ProblemAsset,
  ProblemOutcome,
  ProblemSourceKind,
  SavedProblemSession,
  TutorPersona,
  TutorSettings,
  TutorTurn,
} from "@/features/shared/domain";

const QUICK_CHIPS = ["給我提示", "舉個例子", "這題不想了"] as const;

type MobileTab = "paper" | "chat";

export function TutorWorkspace() {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspaceState);
  const [problemOpen, setProblemOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("paper");
  const settings = useSyncExternalStore(
    subscribeTutorSettings,
    getTutorSettingsSnapshot,
    getTutorSettingsServerSnapshot,
  );
  const [models, setModels] = useState<ModelOption[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const canvasRef = useRef<HandwritingCanvasHandle | null>(null);
  const cameraInputId = useId();
  const fileInputId = useId();
  const workPhotoInputId = useId();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const guideAbortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollerRef = useRef<HTMLDivElement | null>(null);
  const hydratedRef = useRef(false);
  const strokesByPageRef = useRef<CanvasStroke[][]>([[]]);
  const scratchpadRef = useRef<ScratchpadState>(createScratchpad());
  const [scratchpad, setScratchpad] = useState<ScratchpadState>(createScratchpad);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [workPhotoDataUrl, setWorkPhotoDataUrl] = useState<string | null>(null);
  const [workPhotoError, setWorkPhotoError] = useState<string | null>(null);
  const [paperHint, setPaperHint] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [phoneUploadOpen, setPhoneUploadOpen] = useState(false);
  const [phoneBatch, setPhoneBatch] = useState<PhoneUploadBatch | null>(null);
  const [splitProblems, setSplitProblems] = useState<SplitProblem[] | null>(
    null,
  );
  const [splitImages, setSplitImages] = useState<
    Record<string, { imageDataUrl: string; mimeType: ImageMimeType }>
  >({});
  const [splitBusy, setSplitBusy] = useState(false);
  const [splitNotice, setSplitNotice] = useState<string | null>(null);
  const [cropPhotoIndex, setCropPhotoIndex] = useState(0);
  const [pendingRegions, setPendingRegions] = useState<
    Array<{ photoId: string; imageDataUrl: string; cropRect: CropRect }>
  >([]);
  const [activeQuestionNumber, setActiveQuestionNumber] = useState<
    number | null
  >(null);
  const [activeSplitProblemId, setActiveSplitProblemId] = useState<
    string | null
  >(null);
  const [activeProblemIncomplete, setActiveProblemIncomplete] = useState(false);
  const [problemPeek, dispatchProblemPeek] = useReducer(
    problemPeekReducer,
    closedProblemPeek,
  );
  const viewportWidth = useSyncExternalStore(
    subscribeViewportWidth,
    getViewportWidth,
    getViewportWidthServerSnapshot,
  );
  const [displayedSeconds, setDisplayedSeconds] = useState(0);
  const elapsedRef = useRef(0);
  const fullscreenChrome = fullscreenChromeForWidth(viewportWidth);
  const phoneFullscreen = fullscreen && fullscreenChrome === "phone";

  function resetScratchpad() {
    const next = createScratchpad();
    scratchpadRef.current = next;
    strokesByPageRef.current = [[]];
    setScratchpad(next);
    canvasRef.current?.restoreStrokes([]);
  }

  function resetLocalUi() {
    setProblemOpen(false);
    setDraft("");
    setMobileTab("paper");
    setTypedAnswer("");
    setWorkPhotoDataUrl(null);
    setWorkPhotoError(null);
    setPaperHint(null);
    setFullscreen(false);
    dispatchProblemPeek({ type: "dismiss" });
    elapsedRef.current = 0;
    setDisplayedSeconds(0);
    resetScratchpad();
  }

  function commitScratchpad(next: ScratchpadState) {
    scratchpadRef.current = next;
    setScratchpad(next);
  }

  function persistCurrentPage() {
    const current = scratchpadRef.current;
    const strokes = canvasRef.current?.exportStrokes() ?? [];
    const hasInk = canvasRef.current?.hasInk() ?? false;
    strokesByPageRef.current[current.activeIndex] = strokes;
    commitScratchpad(
      updateScratchpadPage(current, current.activeIndex, {
        hasInk,
        snapshotDataUrl: hasInk
          ? canvasRef.current?.exportPngDataUrl()
          : undefined,
      }),
    );
  }

  function abortGuide() {
    guideAbortRef.current?.abort();
    guideAbortRef.current = null;
  }

  const session = activeSession(state);
  const turnCount = session?.turns.length ?? 0;
  const pending = state.view === "ready" ? state.pending : false;

  useEffect(() => {
    if (!hydratedRef.current) {
      return;
    }
    const result = saveSessions(state.sessions);
    if (result.ok && result.trimmed) {
      dispatch({ type: "sessions_replaced", sessions: result.sessions });
    }
    if (result.warning) {
      dispatch({ type: "storage_warning", warning: result.warning });
    }
  }, [state.sessions]);

  useEffect(() => {
    dispatch({ type: "sessions_hydrated", sessions: loadSessions() });
    hydratedRef.current = true;
    return () => {
      hydratedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/models")
      .then(async (response) => {
        const payload: unknown = await response.json();
        const parsed = parseAvailableModelsResponse(payload);
        if (!cancelled && parsed.ok) {
          setModels(parsed.value.models);
          const current = getTutorSettingsSnapshot();
          const nextId =
            current.modelId &&
            parsed.value.models.some((model) => model.id === current.modelId)
              ? current.modelId
              : parsed.value.defaultModelId || undefined;
          if (nextId !== current.modelId) {
            saveTutorSettings({ ...current, modelId: nextId });
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setModels([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateSettings(next: TutorSettings) {
    saveTutorSettings(next);
  }

  useEffect(() => {
    sessionIdRef.current = session?.id ?? null;
  }, [session?.id]);

  useEffect(() => {
    if (state.view !== "ready" || !session?.id) {
      return;
    }
    const sessionId = session.id;
    const timerId = window.setInterval(() => {
      if (document.visibilityState !== "visible") {
        return;
      }
      const next = incrementElapsedSeconds(elapsedRef.current);
      elapsedRef.current = next;
      setDisplayedSeconds(next);
      dispatch({
        type: "elapsed_seconds_changed",
        sessionId,
        elapsedSeconds: next,
      });
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [state.view, session?.id]);

  useEffect(() => {
    const scroller = chatScrollerRef.current;
    if (!scroller) {
      return;
    }
    scroller.scrollTop = scroller.scrollHeight;
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [turnCount, pending, problemOpen, mobileTab, session?.id]);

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
  }, [state.view]);

  async function chooseFile(file: File) {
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
    dispatch({ type: "crop_started", imageDataUrl, mimeType });
  }

  async function importPreparedImage(
    imageDataUrl: string,
    mimeType: ImageMimeType,
    sourceKind: ProblemSourceKind,
    extractedTextOverride?: string,
  ) {
    dispatch({ type: "import_started", previewUrl: imageDataUrl, sourceKind });

    try {
      const response = await fetch("/api/problem/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl, mimeType, settings }),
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
      const importedProblem =
        extractedTextOverride && extractedTextOverride.trim().length > 0
          ? { ...problem.value, extractedText: extractedTextOverride.trim() }
          : problem.value;
      const now = new Date().toISOString();
      const greetingTurn: TutorTurn = {
        id: crypto.randomUUID(),
        role: "tutor",
        text: getPersonaOpeningGreeting(settings.persona, importedProblem.topic),
        createdAt: now,
      };
      const nextSession: SavedProblemSession = {
        id: crypto.randomUUID(),
        sourceKind,
        problem: importedProblem,
        turns: [greetingTurn],
        outcome: "in_progress",
        createdAt: now,
        updatedAt: now,
      };
      abortGuide();
      resetLocalUi();
      dispatch({ type: "import_succeeded", session: nextSession });
    } catch {
      dispatch({ type: "import_failed", error: "題目匯入失敗，請再試一次。" });
    }
  }

  async function rebuildSplitImages(
    problems: SplitProblem[],
    batch: PhoneUploadBatch,
  ) {
    const images: Record<
      string,
      { imageDataUrl: string; mimeType: ImageMimeType }
    > = {};
    for (const problem of problems) {
      images[problem.id] = await joinSplitProblemForBatch(problem, batch);
    }
    setSplitImages(images);
  }

  async function joinSplitProblem(problem: SplitProblem) {
    if (!phoneBatch) {
      throw new Error("missing photo batch");
    }
    const regions = problem.regions.flatMap((region) => {
      const photo = phoneBatch.photos.find((item) => item.id === region.photoId);
      return photo
        ? [{ imageDataUrl: photo.imageDataUrl, cropRect: region.rect }]
        : [];
    });
    return stackCroppedRegions(regions);
  }

  async function splitPhoneBatch(batch: PhoneUploadBatch) {
    setSplitBusy(true);
    setSplitNotice(null);
    try {
      const response = await fetch("/api/problem/split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos: batch.photos.map((photo, index) => ({
            id: photo.id,
            mimeType: photo.mimeType,
            imageDataUrl: photo.imageDataUrl,
            uploadIndex: index,
          })),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok || !isRecord(payload) || !Array.isArray(payload.problems)) {
        setSplitNotice("題目拆分失敗，請再試一次。");
        return;
      }
      const problems = payload.problems as SplitProblem[];
      const images: Record<
        string,
        { imageDataUrl: string; mimeType: ImageMimeType }
      > = {};
      for (const problem of problems) {
        images[problem.id] = await joinSplitProblemForBatch(problem, batch);
      }
      setSplitImages(images);
      setSplitProblems(problems);
    } catch {
      setSplitNotice("題目拆分失敗，請再試一次。");
    } finally {
      setSplitBusy(false);
    }
  }

  async function joinSplitProblemForBatch(
    problem: SplitProblem,
    batch: PhoneUploadBatch,
  ) {
    const regions = problem.regions.flatMap((region) => {
      const photo = batch.photos.find((item) => item.id === region.photoId);
      return photo
        ? [{ imageDataUrl: photo.imageDataUrl, cropRect: region.rect }]
        : [];
    });
    return stackCroppedRegions(regions);
  }

  async function startSplitProblem(problem: SplitProblem) {
    const image = splitImages[problem.id] ?? (await joinSplitProblem(problem));
    setActiveQuestionNumber(problem.questionNumber);
    setActiveSplitProblemId(problem.id);
    setActiveProblemIncomplete(problem.completeness === "missing-continuation");
    await importPreparedImage(
      image.imageDataUrl,
      image.mimeType,
      "exam",
      problem.extractedText,
    );
  }

  async function finishJoinedCrop() {
    if (state.view !== "cropping" || !phoneBatch) {
      return;
    }
    const photo = phoneBatch.photos[cropPhotoIndex];
    const regions = [
      ...pendingRegions,
      ...(photo
        ? [
            {
              photoId: photo.id,
              imageDataUrl: photo.imageDataUrl,
              cropRect: state.draft.cropRect,
            },
          ]
        : []),
    ];
    const joined = await stackCroppedRegions(
      regions.map((region) => ({
        imageDataUrl: region.imageDataUrl,
        cropRect: region.cropRect,
      })),
    );
    setPendingRegions([]);
    await importPreparedImage(
      joined.imageDataUrl,
      joined.mimeType,
      state.draft.sourceKind,
    );
  }

  async function refreshPhoneBatch() {
    if (!phoneBatch) {
      return;
    }
    const response = await fetch(
      `/api/phone-upload/sessions/${phoneBatch.sessionToken}?bytes=1`,
    );
    const payload: unknown = await response.json();
    if (!response.ok || !isRecord(payload) || !Array.isArray(payload.photos)) {
      return;
    }
    const photos = payload.photos.flatMap((photo) => {
      if (
        !isRecord(photo) ||
        typeof photo.id !== "string" ||
        typeof photo.imageDataUrl !== "string" ||
        (photo.mimeType !== "image/png" &&
          photo.mimeType !== "image/jpeg" &&
          photo.mimeType !== "image/webp")
      ) {
        return [];
      }
      return [
        {
          id: photo.id,
          mimeType: photo.mimeType,
          imageDataUrl: photo.imageDataUrl,
        } satisfies ReceivedPhonePhoto,
      ];
    });
    const nextBatch = { ...phoneBatch, photos };
    setPhoneBatch(nextBatch);
    if (splitProblems || activeSplitProblemId) {
      await splitPhoneBatch(nextBatch);
      if (activeSplitProblemId && state.view === "ready") {
        const session = activeSession(state);
        const updated = findStartedProblem(
          (await splitProblemsFromBatch(nextBatch)) ?? [],
          {
            problemId: activeSplitProblemId,
            questionNumber: activeQuestionNumber,
            sessionId: session?.id ?? "",
          },
        );
        if (session && updated) {
          const started = splitProblems?.find(
            (problem) => problem.id === activeSplitProblemId,
          );
          const merged = started
            ? appendMissingRegions(started, updated)
            : updated;
          const image = await joinSplitProblemForBatch(merged, nextBatch);
          dispatch({
            type: "session_problem_updated",
            sessionId: session.id,
            problem: {
              ...session.problem,
              imageDataUrl: image.imageDataUrl,
              mimeType: image.mimeType,
              extractedText: merged.extractedText || session.problem.extractedText,
            },
          });
          setActiveProblemIncomplete(
            merged.completeness === "missing-continuation",
          );
          setActiveSplitProblemId(updated.id);
        }
      }
    }
  }

  async function splitProblemsFromBatch(batch: PhoneUploadBatch) {
    const response = await fetch("/api/problem/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photos: batch.photos.map((photo, index) => ({
          id: photo.id,
          mimeType: photo.mimeType,
          imageDataUrl: photo.imageDataUrl,
          uploadIndex: index,
        })),
      }),
    });
    const payload: unknown = await response.json();
    if (!response.ok || !isRecord(payload) || !Array.isArray(payload.problems)) {
      return null;
    }
    return payload.problems as SplitProblem[];
  }

  async function confirmCrop(useFullImage: boolean) {
    if (state.view !== "cropping") {
      return;
    }
    const { draft: cropDraft } = state;
    try {
      if (useFullImage) {
        await importPreparedImage(
          cropDraft.imageDataUrl,
          cropDraft.mimeType,
          cropDraft.sourceKind,
        );
        return;
      }
      const cropped = await cropImageToDataUrl(
        cropDraft.imageDataUrl,
        cropDraft.cropRect,
      );
      await importPreparedImage(
        cropped.imageDataUrl,
        cropped.mimeType,
        cropDraft.sourceKind,
      );
    } catch {
      dispatch({ type: "import_failed", error: "題目裁切失敗，請再試一次。" });
    }
  }

  async function sendGuide(
    studentText: string,
    includeCanvas: boolean,
    extras?: {
      typedAnswer?: string;
      workPhotoDataUrl?: string;
      canvasSnapshotDataUrls?: string[];
    },
  ) {
    if (state.view !== "ready" || state.pending || !session) {
      return;
    }

    if (includeCanvas) {
      persistCurrentPage();
    }
    const canvasSnapshotDataUrls = includeCanvas
      ? extras?.canvasSnapshotDataUrls ??
        selectNonBlankSnapshots(scratchpadRef.current)
      : [];
    const canvasSnapshotDataUrl = canvasSnapshotDataUrls[0];
    const typed = extras?.typedAnswer?.trim() ?? "";
    const workPhoto = extras?.workPhotoDataUrl;
    const text = studentText.trim();
    if (
      !text &&
      canvasSnapshotDataUrls.length === 0 &&
      typed.length === 0 &&
      !workPhoto
    ) {
      if (includeCanvas) {
        setPaperHint(GUIDE_TEXT_REQUIRED_MESSAGE);
      } else {
        dispatch({
          type: "request_failed",
          error: GUIDE_TEXT_REQUIRED_MESSAGE,
        });
      }
      return;
    }

    setPaperHint(null);
    const studentTurn: TutorTurn = {
      id: crypto.randomUUID(),
      role: "student",
      text: text || typed || "我把計算紙上的步驟送給老師看。",
      canvasSnapshotDataUrl,
      createdAt: new Date().toISOString(),
    };
    dispatch({ type: "student_turn_added", turn: studentTurn });
    setDraft("");
    setMobileTab("chat");

    const sessionId = session.id;
    guideAbortRef.current?.abort();
    const abort = new AbortController();
    guideAbortRef.current = abort;

    try {
      const response = await fetch("/api/tutor/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.signal,
        body: JSON.stringify({
          problem: session.problem,
          turns: session.turns,
          studentText: studentTurn.text,
          canvasSnapshotDataUrl,
          canvasSnapshotDataUrls:
            canvasSnapshotDataUrls.length > 0
              ? canvasSnapshotDataUrls
              : undefined,
          typedAnswer: typed || undefined,
          workPhotoDataUrl: workPhoto,
          settings,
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
      void chooseFile(file);
    }
  }

  async function chooseWorkPhoto(file: File) {
    const mimeType = normalizeMimeType(file.type);
    if (!mimeType) {
      setWorkPhotoError(IMAGE_MIME_MESSAGE);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setWorkPhotoError(IMAGE_TOO_LARGE_MESSAGE);
      return;
    }
    try {
      const imageDataUrl = await readFileAsDataUrl(file);
      setWorkPhotoDataUrl(imageDataUrl);
      setWorkPhotoError(null);
      setPaperHint(null);
    } catch {
      setWorkPhotoError(IMAGE_MIME_MESSAGE);
    }
  }

  function onWorkPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void chooseWorkPhoto(file);
    }
  }

  function addPage() {
    persistCurrentPage();
    const current = scratchpadRef.current;
    if (!canAddScratchpadPage(current)) {
      return;
    }
    const next = addScratchpadPage(current, crypto.randomUUID());
    strokesByPageRef.current = [...strokesByPageRef.current, []];
    commitScratchpad(next);
    canvasRef.current?.restoreStrokes([]);
  }

  function switchPage(index: number) {
    persistCurrentPage();
    const next = switchScratchpadPage(scratchpadRef.current, index);
    commitScratchpad(next);
    canvasRef.current?.restoreStrokes(
      strokesByPageRef.current[next.activeIndex] ?? [],
    );
  }

  function openFullscreen() {
    persistCurrentPage();
    setFullscreen(true);
  }

  function closeFullscreen() {
    persistCurrentPage();
    dispatchProblemPeek({ type: "dismiss" });
    setFullscreen(false);
  }

  function submitWork() {
    persistCurrentPage();
    void sendGuide("", true, {
      typedAnswer,
      workPhotoDataUrl: workPhotoDataUrl ?? undefined,
      canvasSnapshotDataUrls: selectNonBlankSnapshots(scratchpadRef.current),
    });
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) {
      void chooseFile(file);
    }
  }

  function openSession(sessionId: string) {
    abortGuide();
    resetLocalUi();
    const target = state.sessions.find((item) => item.id === sessionId);
    const start = target?.elapsedSeconds ?? 0;
    elapsedRef.current = start;
    setDisplayedSeconds(start);
    dispatch({ type: "open_session", sessionId });
  }

  function goToCenter() {
    abortGuide();
    resetLocalUi();
    dispatch({ type: "go_to_center" });
  }

  function switchSession(delta: -1 | 1) {
    if (state.view !== "ready") {
      return;
    }
    const nextId = adjacentSessionId(
      state.sessions,
      state.activeSessionId,
      delta,
    );
    if (nextId) {
      openSession(nextId);
    }
  }

  const ready = state.view === "ready" ? state : null;
  const position =
    ready && session
      ? sessionPosition(state.sessions, session.id)
      : null;

  return (
    <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-[var(--ground)] text-[var(--ink)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="flex min-h-14 w-full min-w-0 flex-wrap items-center gap-2 px-4 py-2 md:px-5">
          <h1 className="order-1 mr-auto text-base font-medium text-[var(--accent)]">
            AI 數學家教
          </h1>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="order-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            AI 設定
          </button>
          {ready && session && position ? (
            <>
              <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-2 md:order-3 md:ml-auto md:w-auto">
                <button
                  type="button"
                  onClick={goToCenter}
                  className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                >
                  ← 學習中心
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="上一題"
                    title="上一題"
                    disabled={position.index <= 1}
                    onClick={() => switchSession(-1)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-sm disabled:opacity-40"
                  >
                    {"<"}
                  </button>
                  <p className="min-w-20 px-1 text-center text-sm">
                    第 {position.index} / {position.total} 題
                  </p>
                  <button
                    type="button"
                    aria-label="下一題"
                    title="下一題"
                    disabled={position.index >= position.total}
                    onClick={() => switchSession(1)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-sm disabled:opacity-40"
                  >
                    {">"}
                  </button>
                </div>
                <span className="topic-sticker px-2.5 py-1 text-sm">
                  {session.problem.topic}
                </span>
                <p
                  className="inline-flex min-h-11 items-center px-1 text-sm"
                  data-testid="problem-timer"
                >
                  本題 {formatElapsedSeconds(displayedSeconds)}
                </p>
                <OutcomeBadge outcome={session.outcome} />
              </div>
            </>
          ) : null}
        </div>
      </header>

      {phoneUploadOpen ? (
        <PhoneUploadDialog
          onClose={() => setPhoneUploadOpen(false)}
          onPickPhoto={(photo: ReceivedPhonePhoto, batch: PhoneUploadBatch) => {
            setPhoneUploadOpen(false);
            setPhoneBatch(batch);
            setSplitProblems(null);
            setPendingRegions([]);
            const index = Math.max(
              0,
              batch.photos.findIndex((item) => item.id === photo.id),
            );
            setCropPhotoIndex(index);
            dispatch({
              type: "crop_started",
              imageDataUrl: photo.imageDataUrl,
              mimeType: photo.mimeType,
            });
          }}
          onAutoSplit={(batch: PhoneUploadBatch) => {
            setPhoneUploadOpen(false);
            setPhoneBatch(batch);
            void splitPhoneBatch(batch);
          }}
        />
      ) : null}

      {phoneBatch && !phoneUploadOpen ? (
        <div className="flex justify-end px-4 pt-3">
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
            onClick={() => void refreshPhoneBatch()}
          >
            🔄 重新整理
          </button>
        </div>
      ) : null}

      {splitProblems && state.view !== "ready" && state.view !== "cropping" ? (
        <SplitProblemList
          problems={splitProblems}
          images={splitImages}
          notice={splitNotice}
          busy={splitBusy}
          onStart={(problem) => void startSplitProblem(problem)}
          onMerge={(index) => {
            setSplitProblems((current) => {
              if (!current || !phoneBatch) {
                return current;
              }
              const next = mergeProblemWithPrevious(current, index);
              void rebuildSplitImages(next, phoneBatch);
              return next;
            });
            setSplitNotice("已合併上一題");
          }}
          onSplit={(index) => {
            setSplitProblems((current) => {
              if (!current || !phoneBatch) {
                return current;
              }
              const next = splitProblemAt(current, index);
              void rebuildSplitImages(next, phoneBatch);
              return next;
            });
            setSplitNotice("已拆開");
          }}
        />
      ) : null}

      {state.view === "cropping" ? (
        <ImageCropper
          imageDataUrl={state.draft.imageDataUrl}
          cropRect={state.draft.cropRect}
          sourceKind={state.draft.sourceKind}
          onCropRectChange={(cropRect) =>
            dispatch({ type: "crop_rect_changed", cropRect })
          }
          onSourceKindChange={(sourceKind) =>
            dispatch({ type: "source_kind_changed", sourceKind })
          }
          onConfirm={() => void confirmCrop(false)}
          onUseFullImage={() => void confirmCrop(true)}
          onCancel={() => {
            setPendingRegions([]);
            dispatch({ type: "crop_cancelled" });
          }}
          batchPhotos={phoneBatch?.photos}
          selectedPhotoIndex={cropPhotoIndex}
          pendingRegionCount={pendingRegions.length}
          onSelectPhoto={
            phoneBatch
              ? (index) => {
                  const photo = phoneBatch.photos[index];
                  if (!photo) {
                    return;
                  }
                  setCropPhotoIndex(index);
                  dispatch({
                    type: "crop_started",
                    imageDataUrl: photo.imageDataUrl,
                    mimeType: photo.mimeType,
                  });
                }
              : undefined
          }
          onContinueCrop={
            phoneBatch
              ? () => {
                  if (state.view !== "cropping" || !phoneBatch) {
                    return;
                  }
                  const photo = phoneBatch.photos[cropPhotoIndex];
                  if (!photo) {
                    return;
                  }
                  setPendingRegions((current) => [
                    ...current,
                    {
                      photoId: photo.id,
                      imageDataUrl: photo.imageDataUrl,
                      cropRect: state.draft.cropRect,
                    },
                  ]);
                }
              : undefined
          }
          onFinishJoined={
            phoneBatch
              ? () => void finishJoinedCrop()
              : undefined
          }
        />
      ) : null}

      {state.view === "importing" ? (
        <main className="flex flex-1 items-center justify-center px-4 py-8">
          <p className="text-[var(--accent)]">正在辨識題目…</p>
        </main>
      ) : null}

      {state.view === "center" && state.sessions.length === 0 && !splitProblems ? (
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
            {state.error ? (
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
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4"
                onClick={() => setPhoneUploadOpen(true)}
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
      ) : null}

      {state.view === "center" && state.sessions.length > 0 && !splitProblems ? (
        <LearningCenter
          sessions={state.sessions}
          filter={state.filter}
          error={state.error}
          storageWarning={state.storageWarning}
          cameraInputId={cameraInputId}
          fileInputId={fileInputId}
          cameraInputRef={cameraInputRef}
          fileInputRef={fileInputRef}
          onFilterChange={(filter) =>
            dispatch({ type: "filter_changed", filter })
          }
          onOpenSession={openSession}
          onDeleteSession={(sessionId) =>
            dispatch({ type: "delete_session", sessionId })
          }
          onPickCamera={() => cameraInputRef.current?.click()}
          onPickFile={() => fileInputRef.current?.click()}
          onPickPhone={() => setPhoneUploadOpen(true)}
          onFileChange={onFileChange}
          onDrop={onDrop}
        />
      ) : null}

      {ready && session ? (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ProblemBar
            problem={session.problem}
            open={problemOpen}
            onToggle={() => setProblemOpen((open) => !open)}
            questionNumber={activeQuestionNumber}
            incomplete={activeProblemIncomplete}
          />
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
              data-testid="scratchpad-pane"
              className={
                fullscreen
                  ? "fixed inset-0 z-40 flex min-h-0 min-w-0 flex-col bg-[var(--ground)]"
                  : `relative min-h-0 min-w-0 flex-col border-[var(--border)] md:flex md:w-[55%] md:border-r ${
                      mobileTab === "paper" ? "flex flex-1" : "hidden md:flex"
                    }`
              }
            >
              <div
                className={`relative flex min-h-0 min-w-0 flex-1 flex-col ${
                  phoneFullscreen ? "gap-2 overflow-visible p-2" : "gap-3 overflow-hidden p-4"
                }`}
              >
                {phoneFullscreen ? null : (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {fullscreen && fullscreenChrome === "wide" ? (
                    <button
                      type="button"
                      aria-label="題目縮圖"
                      title="題目縮圖"
                      aria-pressed={problemPeek.status === "open"}
                      onClick={() => dispatchProblemPeek({ type: "toggle" })}
                      className="relative z-40 inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-0.5"
                    >
                      <Image
                        src={session.problem.imageDataUrl}
                        alt=""
                        width={56}
                        height={56}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : null}
                  {scratchpad.pages.map((page, index) => (
                    <button
                      key={page.id}
                      type="button"
                      aria-label={`第 ${index + 1} 頁計算紙`}
                      aria-pressed={scratchpad.activeIndex === index}
                      onClick={() => switchPage(index)}
                      className={`inline-flex h-11 min-w-11 items-center justify-center rounded-[6px] border px-3 text-sm ${
                        scratchpad.activeIndex === index
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface)]"
                      }`}
                    >
                      {index + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="新增計算紙頁"
                    disabled={!canAddScratchpadPage(scratchpad)}
                    onClick={addPage}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-lg disabled:opacity-40"
                  >
                    +
                  </button>
                  {fullscreen ? (
                    <button
                      type="button"
                      onClick={closeFullscreen}
                      className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                    >
                      返回
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openFullscreen}
                      className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                    >
                      全螢幕
                    </button>
                  )}
                  {!canAddScratchpadPage(scratchpad) ? (
                    <p className="text-sm text-[var(--ink-soft)]">
                      {SCRATCHPAD_PAGE_LIMIT_MESSAGE}
                    </p>
                  ) : null}
                </div>
                )}
                <HandwritingCanvas
                  key={session.id}
                  ref={canvasRef}
                  compactToolbar={phoneFullscreen}
                  canAddPage={canAddScratchpadPage(scratchpad)}
                  onAddPage={phoneFullscreen ? addPage : undefined}
                  leadingToolbar={
                    phoneFullscreen ? (
                      <PhoneFullscreenLeading
                        scratchpad={scratchpad}
                        onSwitchPage={switchPage}
                        onClose={closeFullscreen}
                      />
                    ) : undefined
                  }
                />
                {fullscreen ? (
                  <FullscreenProblemPeek
                    problem={session.problem}
                    chrome={fullscreenChrome}
                    state={problemPeek}
                    dispatch={dispatchProblemPeek}
                  />
                ) : null}
                {fullscreen ? null : (
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="typed-answer">
                      輸入答案
                    </label>
                    <input
                      id="typed-answer"
                      aria-label="輸入答案"
                      value={typedAnswer}
                      onChange={(event) => setTypedAnswer(event.target.value)}
                      placeholder="輸入答案，例如 A、x=4"
                      className="min-h-11 min-w-0 flex-1 rounded-[6px] border border-[var(--border)] px-3"
                    />
                    <button
                      type="button"
                      onClick={() => workPhotoInputRef.current?.click()}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                    >
                      紙本算式
                    </button>
                    <input
                      id={workPhotoInputId}
                      ref={workPhotoInputRef}
                      className="hidden"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      data-testid="work-photo-input"
                      onChange={onWorkPhotoChange}
                    />
                  </div>
                  {workPhotoDataUrl ? (
                    <div className="flex items-center gap-2">
                      <Image
                        src={workPhotoDataUrl}
                        alt="紙本算式預覽"
                        width={88}
                        height={88}
                        unoptimized
                        className="h-16 w-16 rounded-[6px] border border-[var(--border)] object-cover"
                      />
                      <button
                        type="button"
                        aria-label="移除紙本算式"
                        onClick={() => setWorkPhotoDataUrl(null)}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] px-3 text-sm"
                      >
                        移除
                      </button>
                    </div>
                  ) : null}
                  {workPhotoError ? (
                    <p className="text-sm text-[var(--bad)]" role="alert">
                      {workPhotoError}
                    </p>
                  ) : null}
                  {paperHint ? (
                    <p className="text-sm text-[var(--bad)]" role="alert">
                      {paperHint}
                    </p>
                  ) : null}
                </div>
                )}
                {fullscreen ? null : (
                <button
                  type="button"
                  disabled={ready.pending}
                  onClick={submitWork}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  送出算式給老師
                </button>
                )}
              </div>
            </section>

            <section
              className={`washi-pane min-h-0 min-w-0 flex-col bg-[var(--surface)] md:flex md:w-[45%] ${
                mobileTab === "chat" ? "flex flex-1" : "hidden md:flex"
              }`}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
                <h2 className="mr-auto text-base font-medium">AI 家教</h2>
                <label className="sr-only" htmlFor="inline-persona">
                  AI 聊天風格
                </label>
                <select
                  id="inline-persona"
                  aria-label="AI 聊天風格"
                  value={settings.persona}
                  onChange={(event) =>
                    updateSettings({
                      ...settings,
                      persona: event.target.value as TutorPersona,
                    })
                  }
                  className="min-h-11 max-w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 text-sm"
                >
                  {TUTOR_PERSONAS.map((persona) => (
                    <option key={persona.id} value={persona.id}>
                      {persona.label}
                    </option>
                  ))}
                </select>
                {models.length > 1 ? (
                  <>
                    <label className="sr-only" htmlFor="inline-model">
                      AI 模型
                    </label>
                    <select
                      id="inline-model"
                      aria-label="AI 模型"
                      value={settings.modelId ?? models[0]?.id ?? ""}
                      onChange={(event) =>
                        updateSettings({
                          ...settings,
                          modelId: event.target.value,
                        })
                      }
                      className="min-h-11 max-w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 text-sm"
                    >
                      {models.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.label}
                        </option>
                      ))}
                    </select>
                  </>
                ) : null}
              </div>
              <div
                ref={chatScrollerRef}
                data-testid="chat-scroller"
                className="lined-paper flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
              >
                {session.turns.length === 0 ? (
                  <p className="text-sm leading-6 text-[var(--ink-soft)]">
                    先在計算紙寫下步驟，再送給老師。老師會先肯定你做對的地方，再問你一個問題。
                  </p>
                ) : null}
                {session.turns.map((turn) => (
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
                {ready.pending ? (
                  <p className="text-sm text-[var(--ink-soft)]">老師正在看你的步驟…</p>
                ) : null}
                {ready.error ? (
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
                      disabled={ready.pending}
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
                    disabled={ready.pending}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                  >
                    送出
                  </button>
                </form>
              </div>
            </section>
          </div>
        </main>
      ) : null}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        models={models}
        onChange={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />

    </div>
  );
}

function subscribeViewportWidth(onStoreChange: () => void) {
  window.addEventListener("resize", onStoreChange);
  return () => window.removeEventListener("resize", onStoreChange);
}

function getViewportWidth() {
  return window.innerWidth;
}

function getViewportWidthServerSnapshot() {
  return 1280;
}

function PhoneFullscreenLeading({
  scratchpad,
  onSwitchPage,
  onClose,
}: {
  scratchpad: ScratchpadState;
  onSwitchPage: (index: number) => void;
  onClose: () => void;
}) {
  return (
    <>
      {scratchpad.pages.map((page, index) => (
        <button
          key={page.id}
          type="button"
          aria-label={`第 ${index + 1} 頁計算紙`}
          aria-pressed={scratchpad.activeIndex === index}
          onClick={() => onSwitchPage(index)}
          className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] border px-2 text-sm ${
            scratchpad.activeIndex === index
              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border)] bg-[var(--surface)]"
          }`}
        >
          {index + 1}
        </button>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="inline-flex h-11 min-w-11 shrink-0 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 text-sm"
      >
        返回
      </button>
    </>
  );
}

function SplitProblemList({
  problems,
  images,
  notice,
  busy,
  onStart,
  onMerge,
  onSplit,
}: {
  problems: SplitProblem[];
  images: Record<string, { imageDataUrl: string; mimeType: ImageMimeType }>;
  notice: string | null;
  busy: boolean;
  onStart: (problem: SplitProblem) => void;
  onMerge: (index: number) => void;
  onSplit: (index: number) => void;
}) {
  return (
    <main className="flex flex-1 flex-col gap-4 overflow-auto px-4 py-4">
      <h2 className="text-2xl font-medium">選擇要開始的題目</h2>
      {busy ? <p>正在拆成單題…</p> : null}
      {notice ? <p>{notice}</p> : null}
      <ul className="grid gap-4" data-testid="split-problem-list">
        {problems.map((problem, index) => (
          <li
            key={problem.id}
            data-testid={
              problem.questionNumber
                ? `split-problem-${problem.questionNumber}`
                : `split-problem-${problem.id}`
            }
            data-question-number={problem.questionNumber ?? ""}
            className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <p className="font-medium">
              {problem.questionNumber
                ? `第 ${problem.questionNumber} 題`
                : "未編號題目"}
            </p>
            {problem.completeness === "missing-continuation" ? (
              <p>{MISSING_CONTINUATION_MARK}</p>
            ) : null}
            {images[problem.id] ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={images[problem.id]!.imageDataUrl}
                  alt={`第 ${problem.questionNumber ?? ""} 題`}
                  data-testid={
                    problem.questionNumber
                      ? `split-problem-image-${problem.questionNumber}`
                      : undefined
                  }
                  className="mt-2 max-h-56 w-auto max-w-full"
                />
              </>
            ) : null}
            <p className="mt-2 text-sm">{problem.extractedText}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
                onClick={() => onStart(problem)}
              >
                開始這一題
              </button>
              {index > 0 ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                  onClick={() => onMerge(index)}
                >
                  合併上一題
                </button>
              ) : null}
              {problem.regions.length > 1 ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                  onClick={() => onSplit(index)}
                >
                  拆開
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

function ProblemBar({
  problem,
  open,
  onToggle,
  questionNumber,
  incomplete,
}: {
  problem: ProblemAsset;
  open: boolean;
  onToggle: () => void;
  questionNumber: number | null;
  incomplete: boolean;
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
        {questionNumber !== null ? (
          <p data-testid="active-question-number">{questionNumber}</p>
        ) : null}
        {incomplete ? (
          <p data-testid="incomplete-problem-mark">{MISSING_CONTINUATION_MARK}</p>
        ) : null}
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
            data-testid="problem-image"
            className="mx-auto max-h-36 w-auto max-w-full rounded-[10px] border border-[var(--border)] object-contain md:max-h-72"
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
