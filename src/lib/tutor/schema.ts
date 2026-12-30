import { parseTutorSettingsStrict } from "./settings";
import type {
  GuideRequest,
  ImageMimeType,
  ImportProblemRequest,
  ModelOption,
  ModelProvider,
  ProblemAsset,
  ProblemOutcome,
  ProblemSourceKind,
  SavedProblemSession,
  SocraticGuidance,
  TutorTurn,
} from "./types";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TOO_LARGE_MESSAGE = "圖片不可超過 5MB。";
export const IMAGE_MIME_MESSAGE = "只支援 JPG、PNG 或 WebP 圖片。";
export const IMAGE_REQUIRED_MESSAGE = "請上傳數學題圖片。";
export const IMAGE_INVALID_MESSAGE = "圖片資料格式不正確。";
export const GUIDE_TEXT_REQUIRED_MESSAGE = "請先寫下算式，或輸入想問老師的話。";
export const GUIDE_PAYLOAD_MESSAGE = "引導請求格式不正確。";
export const MODEL_RESPONSE_MESSAGE = "家教回覆格式不正確，請再試一次。";
export const SETTINGS_INVALID_MESSAGE = "AI 設定格式不正確。";
export const MODELS_RESPONSE_MESSAGE = "可用模型清單格式不正確。";

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const DATA_URL_PATTERN =
  /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export function isImageMimeType(value: string): value is ImageMimeType {
  return value === "image/png" || value === "image/jpeg" || value === "image/webp";
}

export function decodedBase64ByteLength(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function parseImageDataUrl(
  imageDataUrl: unknown,
  mimeTypeHint?: unknown,
): ParseResult<{ imageDataUrl: string; mimeType: ImageMimeType; byteLength: number }> {
  if (typeof imageDataUrl !== "string" || imageDataUrl.length === 0) {
    return { ok: false, error: IMAGE_REQUIRED_MESSAGE };
  }

  const match = DATA_URL_PATTERN.exec(imageDataUrl);
  if (!match) {
    if (imageDataUrl.startsWith("data:image/")) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
    return { ok: false, error: IMAGE_INVALID_MESSAGE };
  }

  const mimeType = match[1];
  const base64 = match[2];
  if (!isImageMimeType(mimeType)) {
    return { ok: false, error: IMAGE_MIME_MESSAGE };
  }

  if (typeof mimeTypeHint === "string" && mimeTypeHint.length > 0) {
    const normalizedHint =
      mimeTypeHint === "image/jpg" ? "image/jpeg" : mimeTypeHint;
    if (!isImageMimeType(normalizedHint)) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
    if (normalizedHint !== mimeType) {
      return { ok: false, error: IMAGE_MIME_MESSAGE };
    }
  }

  const byteLength = decodedBase64ByteLength(base64);
  if (byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: IMAGE_TOO_LARGE_MESSAGE };
  }

  return { ok: true, value: { imageDataUrl, mimeType, byteLength } };
}

export function parseImportProblemRequest(
  raw: unknown,
): ParseResult<ImportProblemRequest> {
  if (!isRecord(raw)) {
    return { ok: false, error: IMAGE_REQUIRED_MESSAGE };
  }

  const parsed = parseImageDataUrl(raw.imageDataUrl, raw.mimeType);
  if (!parsed.ok) {
    return parsed;
  }

  const settings = parseTutorSettingsStrict(raw.settings);
  if (!settings.ok) {
    return { ok: false, error: SETTINGS_INVALID_MESSAGE };
  }

  return {
    ok: true,
    value: {
      imageDataUrl: parsed.value.imageDataUrl,
      mimeType: parsed.value.mimeType,
      settings: settings.value,
    },
  };
}

export function parseProblemAsset(raw: unknown): ParseResult<ProblemAsset> {
  if (!isRecord(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const image = parseImageDataUrl(raw.imageDataUrl, raw.mimeType);
  if (!image.ok) {
    return image;
  }

  if (typeof raw.extractedText !== "string" || typeof raw.topic !== "string") {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const extractedText = raw.extractedText.trim();
  const topic = raw.topic.trim();
  if (extractedText.length === 0 || topic.length === 0) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  return {
    ok: true,
    value: {
      imageDataUrl: image.value.imageDataUrl,
      mimeType: image.value.mimeType,
      extractedText,
      topic,
    },
  };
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

  if (studentText.length === 0 && canvasSnapshotDataUrl === undefined) {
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
      settings: settings.value,
    },
  };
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

export function parseImportedProblem(
  raw: unknown,
  image: ImportProblemRequest,
): ParseResult<ProblemAsset> {
  if (!isRecord(raw)) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }
  if (typeof raw.extractedText !== "string" || typeof raw.topic !== "string") {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }
  const extractedText = raw.extractedText.trim();
  const topic = raw.topic.trim();
  if (extractedText.length === 0 || topic.length === 0) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }
  return {
    ok: true,
    value: {
      imageDataUrl: image.imageDataUrl,
      mimeType: image.mimeType,
      extractedText,
      topic,
    },
  };
}

export function parseSocraticGuidance(
  raw: unknown,
): ParseResult<SocraticGuidance> {
  if (!isRecord(raw)) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }

  if (
    typeof raw.observation !== "string" ||
    typeof raw.hintQuestion !== "string" ||
    typeof raw.isSolved !== "boolean"
  ) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }

  if (
    raw.nextMicroStep !== undefined &&
    raw.nextMicroStep !== null &&
    typeof raw.nextMicroStep !== "string"
  ) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }

  const observation = raw.observation.trim();
  const hintQuestion = raw.hintQuestion.trim();
  const nextMicroStep =
    typeof raw.nextMicroStep === "string" ? raw.nextMicroStep.trim() : "";
  if (observation.length === 0 || hintQuestion.length === 0) {
    return { ok: false, error: MODEL_RESPONSE_MESSAGE };
  }

  let suggestedOutcome: ProblemOutcome | undefined;
  if (raw.suggestedOutcome !== undefined && raw.suggestedOutcome !== null) {
    if (!isProblemOutcome(raw.suggestedOutcome)) {
      return { ok: false, error: MODEL_RESPONSE_MESSAGE };
    }
    suggestedOutcome = raw.suggestedOutcome;
  }

  return {
    ok: true,
    value: {
      observation,
      hintQuestion,
      nextMicroStep,
      isSolved: raw.isSolved,
      suggestedOutcome,
    },
  };
}

export function isProblemOutcome(value: unknown): value is ProblemOutcome {
  return value === "correct" || value === "incorrect" || value === "conceptStuck";
}

export function isProblemSourceKind(value: unknown): value is ProblemSourceKind {
  return value === "homework" || value === "exam";
}

export function parseSavedProblemSession(
  raw: unknown,
): ParseResult<SavedProblemSession> {
  if (!isRecord(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  if (
    typeof raw.id !== "string" ||
    raw.id.trim().length === 0 ||
    !isProblemSourceKind(raw.sourceKind) ||
    typeof raw.createdAt !== "string" ||
    typeof raw.updatedAt !== "string"
  ) {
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

  if (raw.outcome !== "in_progress" && !isProblemOutcome(raw.outcome)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  return {
    ok: true,
    value: {
      id: raw.id,
      sourceKind: raw.sourceKind,
      problem: problem.value,
      turns,
      outcome: raw.outcome,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    },
  };
}

export function parseSavedProblemSessions(
  raw: unknown,
): ParseResult<SavedProblemSession[]> {
  if (!Array.isArray(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  const sessions: SavedProblemSession[] = [];
  for (const item of raw) {
    const parsed = parseSavedProblemSession(item);
    if (!parsed.ok) {
      return parsed;
    }
    sessions.push(parsed.value);
  }
  return { ok: true, value: sessions };
}

export function parseTutorTurn(raw: unknown): ParseResult<TutorTurn> {
  if (!isRecord(raw)) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }
  if (
    typeof raw.id !== "string" ||
    (raw.role !== "student" && raw.role !== "tutor") ||
    typeof raw.text !== "string" ||
    typeof raw.createdAt !== "string"
  ) {
    return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
  }

  const turn: TutorTurn = {
    id: raw.id,
    role: raw.role,
    text: raw.text,
    createdAt: raw.createdAt,
  };

  if (raw.canvasSnapshotDataUrl !== undefined) {
    const canvas = parseImageDataUrl(raw.canvasSnapshotDataUrl);
    if (!canvas.ok) {
      return canvas;
    }
    turn.canvasSnapshotDataUrl = canvas.value.imageDataUrl;
  }

  if (raw.guidance !== undefined) {
    const guidance = parseSocraticGuidance(raw.guidance);
    if (!guidance.ok) {
      return { ok: false, error: GUIDE_PAYLOAD_MESSAGE };
    }
    turn.guidance = guidance.value;
  }

  return { ok: true, value: turn };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
