import { parseTutorSettingsStrict } from "@/features/tutor-settings";
import {
  GUIDE_PAYLOAD_MESSAGE,
  GUIDE_TEXT_REQUIRED_MESSAGE,
  MODELS_RESPONSE_MESSAGE,
  SETTINGS_INVALID_MESSAGE,
  parseImageDataUrl,
  parseProblemAsset,
  parseTutorTurn,
} from "@/features/shared/domain";
import type {
  GuideRequest,
  ModelOption,
  ModelProvider,
  ParseResult,
  TutorTurn,
} from "@/features/shared/domain";
import { MAX_SCRATCHPAD_PAGES } from "./scratchpad";

export { GUIDE_TEXT_REQUIRED_MESSAGE, MODELS_RESPONSE_MESSAGE };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseGuideRequest(raw: unknown): ParseResult<GuideRequest> {
  if (!isRecord(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const problem = parseProblemAsset(raw.problem);
  if (!problem.ok) {
    return problem;
  }

  if (!Array.isArray(raw.turns)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const turns: TutorTurn[] = [];
  for (const turn of raw.turns) {
    const parsedTurn = parseTutorTurn(turn);
    if (!parsedTurn.ok) {
      return parsedTurn;
    }
    turns.push(parsedTurn.value);
  }

  if (typeof raw.studentText !== "string") {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const studentText = raw.studentText.trim();
  let canvasSnapshotDataUrl: string | undefined;
  if (raw.canvasSnapshotDataUrl !== undefined) {
    const canvas = parseImageDataUrl(raw.canvasSnapshotDataUrl, "image/png");
    if (!canvas.ok) {
      return canvas;
    }
    canvasSnapshotDataUrl = canvas.value.imageDataUrl;
  }

  const canvasSnapshots = parseCanvasSnapshotDataUrls(raw.canvasSnapshotDataUrls);
  if (!canvasSnapshots.ok) {
    return canvasSnapshots;
  }

  let typedAnswer: string | undefined;
  if (raw.typedAnswer !== undefined) {
    if (typeof raw.typedAnswer !== "string") {
      return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
    }
    const trimmedAnswer = raw.typedAnswer.trim();
    if (trimmedAnswer.length > 0) {
      typedAnswer = trimmedAnswer;
    }
  }

  let workPhotoDataUrl: string | undefined;
  if (raw.workPhotoDataUrl !== undefined) {
    const workPhoto = parseImageDataUrl(raw.workPhotoDataUrl);
    if (!workPhoto.ok) {
      return workPhoto;
    }
    workPhotoDataUrl = workPhoto.value.imageDataUrl;
  }

  if (
    studentText.length === 0 &&
    canvasSnapshotDataUrl === undefined &&
    canvasSnapshots.value.length === 0 &&
    typedAnswer === undefined &&
    workPhotoDataUrl === undefined
  ) {
    return { ok: false, error: GUIDE_TEXT_REQUIRED_MESSAGE };
  }

  const settings = parseTutorSettingsStrict(raw.settings);
  if (!settings.ok) {
    return { ok: false, error: SETTINGS_INVALID_MESSAGE };
  }

  return {
    ok: true,
    value: {
      problem: problem.value,
      turns,
      studentText,
      canvasSnapshotDataUrl,
      canvasSnapshotDataUrls:
        canvasSnapshots.value.length > 0 ? canvasSnapshots.value : undefined,
      typedAnswer,
      workPhotoDataUrl,
      settings: settings.value,
    },
  };
}

function parseCanvasSnapshotDataUrls(
  raw: unknown,
): ParseResult<string[]> {
  if (raw === undefined) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw) || raw.length > MAX_SCRATCHPAD_PAGES) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const snapshots: string[] = [];
  for (const item of raw) {
    const canvas = parseImageDataUrl(item, "image/png");
    if (!canvas.ok) {
      return canvas;
    }
    snapshots.push(canvas.value.imageDataUrl);
  }
  return { ok: true, value: snapshots };
}

export function listGuideCanvasSnapshots(request: GuideRequest): string[] {
  if (request.canvasSnapshotDataUrls && request.canvasSnapshotDataUrls.length > 0) {
    return request.canvasSnapshotDataUrls;
  }
  if (request.canvasSnapshotDataUrl) {
    return [request.canvasSnapshotDataUrl];
  }
  return [];
}

export function parseAvailableModelsResponse(
  raw: unknown,
): ParseResult<{ models: ModelOption[]; defaultModelId: string }> {
  if (!isRecord(raw) || !Array.isArray(raw.models)) {
    return { ok: false, error: MODELS_RESPONSE_MESSAGE };
  }
  if (typeof raw.defaultModelId !== "string") {
    return { ok: false, error: MODELS_RESPONSE_MESSAGE };
  }

  const models: ModelOption[] = [];
  for (const item of raw.models) {
    const parsed = parseModelOption(item);
    if (!parsed.ok) {
      return parsed;
    }
    models.push(parsed.value);
  }

  return {
    ok: true,
    value: {
      models,
      defaultModelId: raw.defaultModelId,
    },
  };
}

function parseModelOption(raw: unknown): ParseResult<ModelOption> {
  if (!isRecord(raw)) {
    return { ok: false, error: MODELS_RESPONSE_MESSAGE };
  }
  if (
    typeof raw.id !== "string" ||
    raw.id.trim().length === 0 ||
    typeof raw.label !== "string" ||
    raw.label.trim().length === 0 ||
    !isModelProvider(raw.provider)
  ) {
    return { ok: false, error: MODELS_RESPONSE_MESSAGE };
  }
  return {
    ok: true,
    value: {
      id: raw.id.trim(),
      provider: raw.provider,
      label: raw.label.trim(),
    },
  };
}

function isModelProvider(value: unknown): value is ModelProvider {
  return (
    value === "gemini" ||
    value === "openai" ||
    value === "anthropic" ||
    value === "mock"
  );
}
