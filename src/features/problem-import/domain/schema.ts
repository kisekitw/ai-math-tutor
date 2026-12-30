import { parseTutorSettingsStrict } from "@/features/tutor-settings";
import {
  IMAGE_REQUIRED_MESSAGE,
  MODEL_RESPONSE_MESSAGE,
  SETTINGS_INVALID_MESSAGE,
  parseImageDataUrl,
} from "@/features/shared/domain";
import type {
  ImportProblemRequest,
  ParseResult,
  ProblemAsset,
} from "@/features/shared/domain";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
