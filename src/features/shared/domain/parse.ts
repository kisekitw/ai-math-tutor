import { parseImageDataUrl } from "./image";
import type { ParseResult } from "./image";
import type {
  ProblemAsset,
  ProblemOutcome,
  ProblemSourceKind,
  SocraticGuidance,
  TutorTurn,
} from "./types";

export const GUIDE_PAYLOAD_MESSAGE = "引導請求格式不正確。";
export const MODEL_RESPONSE_MESSAGE = "家教回覆格式不正確，請再試一次。";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
