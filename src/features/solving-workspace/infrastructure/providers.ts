import type {
  ProviderResolution,
  TutorProvider,
} from "../application/tutor-provider";
import {
  buildGuideSystemPrompt,
  buildGuideUserPrompt,
  buildImportUserPrompt,
  IMPORT_SYSTEM_PROMPT,
  isOffTopicStudentText,
  studentGaveUp,
} from "../domain/prompts";
import {
  fallbackSplitFromPhotos,
  mockSplitExamBatch,
  parseImportedProblem,
  parseSplitProblemsResponse,
} from "@/features/problem-import/server";
import type {
  SplitProblem,
  SplitProblemsRequest,
} from "@/features/problem-import/server";
import { DEFAULT_TUTOR_SETTINGS } from "@/features/tutor-settings";
import {
  MODEL_RESPONSE_MESSAGE,
  isImageMimeType,
  parseSocraticGuidance,
} from "@/features/shared/domain";
import type {
  GuideRequest,
  ImageMimeType,
  ImportProblemRequest,
  ModelOption,
  ProblemAsset,
  SocraticGuidance,
  TutorSettings,
} from "@/features/shared/domain";
import { listGuideCanvasSnapshots } from "../domain/schema";

export const TUTOR_UNCONFIGURED_MESSAGE =
  "尚未設定家教服務。請在伺服器設定 GEMINI_API_KEY，或啟用 TUTOR_TEST_MODE=1。";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.8-flash";
export const DEFAULT_GEMINI_RETRY_BACKOFF_MS = 800;
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-20250514";

export const MOCK_MODELS: ModelOption[] = [
  { id: "mock-gemini", provider: "mock", label: "Gemini 3.5 Flash-Lite" },
  { id: "mock-openai", provider: "mock", label: "ChatGPT (GPT-4o)" },
  { id: "mock-anthropic", provider: "mock", label: "Claude Sonnet" },
];

export type GeminiTutorOptions = {
  fallbackModel?: string;
  retryBackoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

export function listAvailableModels(
  env: NodeJS.ProcessEnv = process.env,
): { models: ModelOption[]; defaultModelId: string } {
  if (env.TUTOR_TEST_MODE === "1") {
    return {
      models: MOCK_MODELS,
      defaultModelId: MOCK_MODELS[0]!.id,
    };
  }

  const models: ModelOption[] = [];
  if (env.GEMINI_API_KEY?.trim()) {
    const id = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    models.push({
      id,
      provider: "gemini",
      label: "Gemini 3.5 Flash-Lite",
    });
  }
  if (env.OPENAI_API_KEY?.trim()) {
    const id = env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
    models.push({
      id,
      provider: "openai",
      label: "ChatGPT (GPT-4o)",
    });
  }
  if (env.ANTHROPIC_API_KEY?.trim()) {
    const id = env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
    models.push({
      id,
      provider: "anthropic",
      label: "Claude Sonnet",
    });
  }

  return {
    models,
    defaultModelId: models[0]?.id ?? "",
  };
}

export function resolveTutorProvider(
  env: NodeJS.ProcessEnv = process.env,
  requestedModelId?: string,
): ProviderResolution {
  if (env.TUTOR_TEST_MODE === "1") {
    return { ok: true, provider: new MockTutorProvider() };
  }

  const available = listAvailableModels(env);
  const requested = requestedModelId?.trim();
  const selected =
    available.models.find((model) => model.id === requested) ??
    available.models[0];

  if (!selected) {
    return { ok: false, status: 503, error: TUTOR_UNCONFIGURED_MESSAGE };
  }

  if (selected.provider === "gemini") {
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return { ok: false, status: 503, error: TUTOR_UNCONFIGURED_MESSAGE };
    }
    const fallbackModel =
      env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_GEMINI_FALLBACK_MODEL;
    const retryBackoffMs =
      env.NODE_ENV === "test" || env.VITEST ? 0 : DEFAULT_GEMINI_RETRY_BACKOFF_MS;
    return {
      ok: true,
      provider: new GeminiTutorProvider(apiKey, selected.id, {
        fallbackModel,
        retryBackoffMs,
      }),
    };
  }

  if (selected.provider === "openai") {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return { ok: false, status: 503, error: TUTOR_UNCONFIGURED_MESSAGE };
    }
    return {
      ok: true,
      provider: new OpenAITutorProvider(apiKey, selected.id),
    };
  }

  if (selected.provider === "anthropic") {
    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      return { ok: false, status: 503, error: TUTOR_UNCONFIGURED_MESSAGE };
    }
    return {
      ok: true,
      provider: new AnthropicTutorProvider(apiKey, selected.id),
    };
  }

  return { ok: false, status: 503, error: TUTOR_UNCONFIGURED_MESSAGE };
}

export class MockTutorProvider implements TutorProvider {
  async importProblem(request: ImportProblemRequest): Promise<ProblemAsset> {
    return {
      imageDataUrl: request.imageDataUrl,
      mimeType: request.mimeType,
      extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
      topic: "一元一次方程式",
    };
  }

  async splitProblems(request: SplitProblemsRequest): Promise<SplitProblem[]> {
    return (
      mockSplitExamBatch(request.photos) ??
      fallbackSplitFromPhotos(request.photos)
    );
  }

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const studentTurns = request.turns.filter((turn) => turn.role === "student");
    const latest = request.studentText;
    const settings = request.settings ?? DEFAULT_TUTOR_SETTINGS;

    if (studentGaveUp(latest)) {
      return {
        observation:
          "沒關係，我們把這題一起看完。兩邊先減 3，得到 2x = 8。兩邊再一起除以 2。",
        hintQuestion: "所以這題的答案是 x = 4。",
        nextMicroStep: "",
        isSolved: false,
        suggestedOutcome: "conceptStuck",
      };
    }

    if (isOffTopicStudentText(latest)) {
      return flavorGuidance(settings, {
        observation: "這題先專心算數學。",
        hintQuestion: "回到 2x + 3 = 11，左邊多出來的 +3 要怎麼處理？",
        nextMicroStep: "",
        isSolved: false,
      });
    }

    if (latest.includes("舉個例子")) {
      return flavorGuidance(settings, {
        observation: "先看一題像的：□ + 3 = 11，我們會先用 11 減 3。",
        hintQuestion: "換回這題 2x + 3 = 11，兩邊要先一起怎麼算？",
        nextMicroStep: "",
        isSolved: false,
      });
    }

    if (latest.includes("給我提示")) {
      if (settings.guidanceMode === "challenge") {
        return flavorGuidance(settings, {
          observation: "先不要急著算完。",
          hintQuestion: "這題你覺得最關鍵的一步是什麼？",
          nextMicroStep: "",
          isSolved: false,
        });
      }
      return flavorGuidance(settings, {
        observation: "左邊現在是 2x + 3。",
        hintQuestion: "如果只想留下 2x，你會先把哪個數字消掉？",
        nextMicroStep: "",
        isSolved: false,
      });
    }

    if (hasSolvingStep(latest)) {
      return flavorGuidance(settings, {
        observation: "兩邊先減 3 得到 2x = 8，這步對了。",
        hintQuestion: "接下來要把 2x 變成一個 x，兩邊要一起怎麼算？",
        nextMicroStep: "",
        isSolved: true,
        suggestedOutcome: "correct",
      });
    }

    if (studentTurns.length >= 1) {
      return flavorGuidance(settings, {
        observation: "先把你想對兩邊做的運算寫一行在計算紙上。",
        hintQuestion: "左邊多出來的 +3 要怎麼拿掉？",
        nextMicroStep: "",
        isSolved: false,
      });
    }

    if (settings.guidanceMode === "challenge") {
      return flavorGuidance(settings, {
        observation: "看到你的算式了。",
        hintQuestion: "你覺得這題要先處理哪一個條件？",
        nextMicroStep: "",
        isSolved: false,
      });
    }

    return flavorGuidance(settings, {
      observation: "看到你的算式了。",
      hintQuestion: "現在左邊有 2x 和 +3，想讓左邊只留 x，你打算先動哪一個？",
      nextMicroStep: "",
      isSolved: false,
    });
  }
}

function flavorGuidance(
  settings: TutorSettings,
  guidance: SocraticGuidance,
): SocraticGuidance {
  if (settings.persona === "funnyClassmate") {
    return {
      ...guidance,
      observation: `嘿，${guidance.observation}`,
    };
  }
  if (settings.persona === "studyBuddy") {
    return {
      ...guidance,
      observation: `我們一起看。${guidance.observation}`,
    };
  }
  if (settings.persona === "cramSchoolPro") {
    return {
      ...guidance,
      observation: `先抓重點。${guidance.observation}`,
    };
  }
  return guidance;
}

export class GeminiTutorProvider implements TutorProvider {
  private readonly fallbackModel: string;
  private readonly retryBackoffMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    private readonly apiKey: string,
    private readonly model: string = DEFAULT_GEMINI_MODEL,
    options: GeminiTutorOptions = {},
  ) {
    this.fallbackModel =
      options.fallbackModel?.trim() || DEFAULT_GEMINI_FALLBACK_MODEL;
    this.retryBackoffMs =
      options.retryBackoffMs ?? DEFAULT_GEMINI_RETRY_BACKOFF_MS;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async importProblem(request: ImportProblemRequest): Promise<ProblemAsset> {
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      fallbackModel: this.fallbackModel,
      retryBackoffMs: this.retryBackoffMs,
      sleep: this.sleep,
      systemPrompt: IMPORT_SYSTEM_PROMPT,
      userPrompt: buildImportUserPrompt(),
      images: [
        {
          mimeType: request.mimeType,
          dataUrl: request.imageDataUrl,
        },
      ],
      schema: {
        type: "OBJECT",
        properties: {
          extractedText: { type: "STRING" },
          topic: { type: "STRING" },
        },
        required: ["extractedText", "topic"],
      },
    });

    const parsed = parseImportedProblem(raw, request);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async splitProblems(request: SplitProblemsRequest): Promise<SplitProblem[]> {
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      fallbackModel: this.fallbackModel,
      retryBackoffMs: this.retryBackoffMs,
      sleep: this.sleep,
      systemPrompt: SPLIT_SYSTEM_PROMPT,
      userPrompt: buildSplitUserPrompt(request.photos.length),
      images: request.photos.map((photo) => ({
        mimeType: photo.mimeType,
        dataUrl: photo.imageDataUrl,
      })),
      schema: SPLIT_SCHEMA,
    });
    const parsed = parseSplitProblemsResponse(
      attachPhotoIds(raw, request.photos),
      request.photos,
    );
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const images = guideRequestImages(request);

    const gaveUp = studentGaveUp(request.studentText);
    const settings = request.settings ?? DEFAULT_TUTOR_SETTINGS;
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      fallbackModel: this.fallbackModel,
      retryBackoffMs: this.retryBackoffMs,
      sleep: this.sleep,
      systemPrompt: buildGuideSystemPrompt(settings, gaveUp),
      userPrompt: buildGuideUserPrompt(request),
      images,
      schema: {
        type: "OBJECT",
        properties: {
          observation: { type: "STRING" },
          hintQuestion: { type: "STRING" },
          nextMicroStep: { type: "STRING" },
          isSolved: { type: "BOOLEAN" },
          suggestedOutcome: {
            type: "STRING",
            enum: ["correct", "incorrect", "conceptStuck"],
          },
        },
        required: ["observation", "hintQuestion", "nextMicroStep", "isSolved"],
      },
    });

    const parsed = parseSocraticGuidance(raw);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }
}

export class OpenAITutorProvider implements TutorProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string = DEFAULT_OPENAI_MODEL,
  ) {}

  async importProblem(request: ImportProblemRequest): Promise<ProblemAsset> {
    const raw = await generateOpenAIJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: IMPORT_SYSTEM_PROMPT,
      userPrompt: buildImportUserPrompt(),
      images: [{ mimeType: request.mimeType, dataUrl: request.imageDataUrl }],
    });
    const parsed = parseImportedProblem(raw, request);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async splitProblems(request: SplitProblemsRequest): Promise<SplitProblem[]> {
    const raw = await generateOpenAIJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: SPLIT_SYSTEM_PROMPT,
      userPrompt: buildSplitUserPrompt(request.photos.length),
      images: request.photos.map((photo) => ({
        mimeType: photo.mimeType,
        dataUrl: photo.imageDataUrl,
      })),
    });
    const parsed = parseSplitProblemsResponse(
      attachPhotoIds(raw, request.photos),
      request.photos,
    );
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const images = guideRequestImages(request);
    const gaveUp = studentGaveUp(request.studentText);
    const settings = request.settings ?? DEFAULT_TUTOR_SETTINGS;
    const raw = await generateOpenAIJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: buildGuideSystemPrompt(settings, gaveUp),
      userPrompt: buildGuideUserPrompt(request),
      images,
    });
    const parsed = parseSocraticGuidance(raw);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }
}

export class AnthropicTutorProvider implements TutorProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string = DEFAULT_ANTHROPIC_MODEL,
  ) {}

  async importProblem(request: ImportProblemRequest): Promise<ProblemAsset> {
    const raw = await generateAnthropicJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: IMPORT_SYSTEM_PROMPT,
      userPrompt: buildImportUserPrompt(),
      images: [{ mimeType: request.mimeType, dataUrl: request.imageDataUrl }],
    });
    const parsed = parseImportedProblem(raw, request);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async splitProblems(request: SplitProblemsRequest): Promise<SplitProblem[]> {
    const raw = await generateAnthropicJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: SPLIT_SYSTEM_PROMPT,
      userPrompt: buildSplitUserPrompt(request.photos.length),
      images: request.photos.map((photo) => ({
        mimeType: photo.mimeType,
        dataUrl: photo.imageDataUrl,
      })),
      maxTokens: 8192,
    });
    const parsed = parseSplitProblemsResponse(
      attachPhotoIds(raw, request.photos),
      request.photos,
    );
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const images = guideRequestImages(request);
    const gaveUp = studentGaveUp(request.studentText);
    const settings = request.settings ?? DEFAULT_TUTOR_SETTINGS;
    const raw = await generateAnthropicJson({
      apiKey: this.apiKey,
      model: this.model,
      systemPrompt: buildGuideSystemPrompt(settings, gaveUp),
      userPrompt: buildGuideUserPrompt(request),
      images,
    });
    const parsed = parseSocraticGuidance(raw);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.value;
  }
}

type GeminiImage = {
  mimeType: string;
  dataUrl: string;
};

type GeminiJsonInput = {
  apiKey: string;
  model: string;
  fallbackModel: string;
  retryBackoffMs: number;
  sleep: (ms: number) => Promise<void>;
  systemPrompt: string;
  userPrompt: string;
  images: GeminiImage[];
  schema: Record<string, unknown>;
};

const RETRYABLE_GEMINI_STATUSES = new Set([502, 503, 504]);

async function generateGeminiJson(input: GeminiJsonInput): Promise<unknown> {
  const parts: Array<Record<string, unknown>> = [{ text: input.userPrompt }];
  for (const image of input.images) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: stripDataUrlPrefix(image.dataUrl),
      },
    });
  }

  const body = JSON.stringify({
    systemInstruction: {
      parts: [{ text: input.systemPrompt }],
    },
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: input.schema,
    },
  });

  const first = await requestGeminiJson(input, input.model, 1, body);
  if (first.ok) {
    return first.value;
  }
  if (!RETRYABLE_GEMINI_STATUSES.has(first.status)) {
    throw first.error;
  }

  await input.sleep(input.retryBackoffMs);

  const second = await requestGeminiJson(input, input.model, 2, body);
  if (second.ok) {
    return second.value;
  }
  if (!RETRYABLE_GEMINI_STATUSES.has(second.status)) {
    throw second.error;
  }

  const fallbackModel = input.fallbackModel.trim();
  if (fallbackModel.length === 0 || fallbackModel === input.model) {
    throw second.error;
  }

  const fallback = await requestGeminiJson(input, fallbackModel, 1, body);
  if (fallback.ok) {
    return fallback.value;
  }
  throw fallback.error;
}

async function requestGeminiJson(
  input: GeminiJsonInput,
  model: string,
  attempt: number,
  body: string,
): Promise<
  | { ok: true; value: unknown }
  | { ok: false; status: number; error: Error }
> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": input.apiKey,
      },
      body,
    },
  );

  if (!response.ok) {
    const detail = await readGeminiErrorDetail(response);
    console.error("Gemini generateContent failed", {
      model,
      attempt,
      status: response.status,
      statusText: response.statusText,
      detail,
    });
    return {
      ok: false,
      status: response.status,
      error: new Error(geminiHttpErrorMessage(response.status, detail)),
    };
  }

  const payload: unknown = await response.json();
  const text = readGeminiText(payload);
  try {
    const parsedJson: unknown = JSON.parse(stripJsonFence(text));
    return { ok: true, value: parsedJson };
  } catch {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function readGeminiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  const first = payload.candidates[0];
  if (!isRecord(first) || !isRecord(first.content) || !Array.isArray(first.content.parts)) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  const texts = first.content.parts
    .filter(isRecord)
    .map((part) => part.text)
    .filter((text): text is string => typeof text === "string");
  const joined = texts.join("").trim();
  if (joined.length === 0) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  return joined;
}

function stripDataUrlPrefix(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return trimmed;
}

function hasSolvingStep(text: string): boolean {
  return /2x\s*=\s*8/.test(text) || /兩邊.{0,8}減\s*3/.test(text);
}

export function toStudentFacingError(error: unknown, fallback: string): string {
  if (error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)) {
    return error.message;
  }
  return fallback;
}

function geminiHttpErrorMessage(status: number, detail: string): string {
  if (
    status === 401 ||
    status === 403 ||
    /API[_ ]KEY_INVALID|API key not valid/i.test(detail)
  ) {
    return "Gemini API 金鑰無效或權限不足，請檢查伺服器設定的 GEMINI_API_KEY。";
  }
  if (status === 404) {
    return "指定的 Gemini 模型目前無法使用，請檢查 GEMINI_MODEL 設定。";
  }
  if (status === 429) {
    return "目前 AI 服務請求已達配額上限，請稍後再試。";
  }
  if (status === 400) {
    return "圖片或請求格式無法處理，請換一張清晰的題目圖片再試。";
  }
  return `家教服務暫時無法使用，請稍後再試（狀態碼 ${status}）。`;
}

async function readGeminiErrorDetail(response: Response): Promise<string> {
  let raw = "";
  try {
    raw = await response.text();
  } catch {
    return "";
  }

  try {
    const payload: unknown = JSON.parse(raw);
    if (isRecord(payload) && isRecord(payload.error)) {
      const message =
        typeof payload.error.message === "string" ? payload.error.message.trim() : "";
      const status =
        typeof payload.error.status === "string" ? payload.error.status.trim() : "";
      const combined = [status, message].filter((part) => part.length > 0).join(": ");
      if (combined.length > 0) {
        return combined.slice(0, 300);
      }
    }
  } catch {
    return raw.trim().slice(0, 300);
  }

  return raw.trim().slice(0, 300);
}

type ProviderImage = {
  mimeType: string;
  dataUrl: string;
};

type ChatJsonInput = {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  images: ProviderImage[];
  maxTokens?: number;
};

async function generateOpenAIJson(input: ChatJsonInput): Promise<unknown> {
  const content: Array<Record<string, unknown>> = [
    { type: "text", text: input.userPrompt },
  ];
  for (const image of input.images) {
    content.push({
      type: "image_url",
      image_url: { url: image.dataUrl },
    });
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${input.apiKey}`,
    },
    body: JSON.stringify({
      model: input.model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await readProviderErrorDetail(response);
    console.error("OpenAI chat completions failed", {
      model: input.model,
      status: response.status,
      statusText: response.statusText,
      detail,
    });
    throw new Error(openaiHttpErrorMessage(response.status, detail));
  }

  const payload: unknown = await response.json();
  const text = readOpenAIText(payload);
  try {
    return JSON.parse(stripJsonFence(text)) as unknown;
  } catch {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
}

async function generateAnthropicJson(input: ChatJsonInput): Promise<unknown> {
  const content: Array<Record<string, unknown>> = [
    { type: "text", text: `${input.userPrompt}\n\n只回傳 JSON。` },
  ];
  for (const image of input.images) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: image.mimeType,
        data: stripDataUrlPrefix(image.dataUrl),
      },
    });
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": input.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: input.model,
      max_tokens: input.maxTokens ?? 2048,
      system: input.systemPrompt,
      messages: [{ role: "user", content }],
    }),
  });

  if (!response.ok) {
    const detail = await readProviderErrorDetail(response);
    console.error("Anthropic messages failed", {
      model: input.model,
      status: response.status,
      statusText: response.statusText,
      detail,
    });
    throw new Error(anthropicHttpErrorMessage(response.status, detail));
  }

  const payload: unknown = await response.json();
  const text = readAnthropicText(payload);
  try {
    return JSON.parse(stripJsonFence(text)) as unknown;
  } catch {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
}

function readOpenAIText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  const first = payload.choices[0];
  if (!isRecord(first) || !isRecord(first.message)) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  const content = first.message.content;
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  return content.trim();
}

function readAnthropicText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.content)) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  const texts = payload.content
    .filter(isRecord)
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .filter((text): text is string => typeof text === "string");
  const joined = texts.join("").trim();
  if (joined.length === 0) {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
  return joined;
}

function openaiHttpErrorMessage(status: number, detail: string): string {
  if (status === 401 || status === 403 || /invalid.?api.?key/i.test(detail)) {
    return "OpenAI API 金鑰無效或權限不足，請檢查伺服器設定的 OPENAI_API_KEY。";
  }
  if (status === 404) {
    return "指定的 OpenAI 模型目前無法使用，請檢查 OPENAI_MODEL 設定。";
  }
  if (status === 429) {
    return "目前 AI 服務請求已達配額上限，請稍後再試。";
  }
  if (status === 400) {
    return "圖片或請求格式無法處理，請換一張清晰的題目圖片再試。";
  }
  return `家教服務暫時無法使用，請稍後再試（狀態碼 ${status}）。`;
}

function anthropicHttpErrorMessage(status: number, detail: string): string {
  if (status === 401 || status === 403 || /invalid.?api.?key/i.test(detail)) {
    return "Anthropic API 金鑰無效或權限不足，請檢查伺服器設定的 ANTHROPIC_API_KEY。";
  }
  if (status === 404) {
    return "指定的 Anthropic 模型目前無法使用，請檢查 ANTHROPIC_MODEL 設定。";
  }
  if (status === 429) {
    return "目前 AI 服務請求已達配額上限，請稍後再試。";
  }
  if (status === 400) {
    return "圖片或請求格式無法處理，請換一張清晰的題目圖片再試。";
  }
  return `家教服務暫時無法使用，請稍後再試（狀態碼 ${status}）。`;
}

async function readProviderErrorDetail(response: Response): Promise<string> {
  let raw = "";
  try {
    raw = await response.text();
  } catch {
    return "";
  }

  try {
    const payload: unknown = JSON.parse(raw);
    if (isRecord(payload) && isRecord(payload.error)) {
      const message =
        typeof payload.error.message === "string"
          ? payload.error.message.trim()
          : "";
      if (message.length > 0) {
        return message.slice(0, 300);
      }
    }
    if (isRecord(payload) && typeof payload.error === "string") {
      return payload.error.trim().slice(0, 300);
    }
  } catch {
    return raw.trim().slice(0, 300);
  }

  return raw.trim().slice(0, 300);
}

function guideRequestImages(
  request: GuideRequest,
): Array<{ mimeType: string; dataUrl: string }> {
  const images: Array<{ mimeType: string; dataUrl: string }> = [
    {
      mimeType: request.problem.mimeType,
      dataUrl: request.problem.imageDataUrl,
    },
  ];
  for (const dataUrl of listGuideCanvasSnapshots(request)) {
    images.push({ mimeType: "image/png", dataUrl });
  }
  if (request.workPhotoDataUrl) {
    images.push({
      mimeType: mimeTypeFromDataUrl(request.workPhotoDataUrl),
      dataUrl: request.workPhotoDataUrl,
    });
  }
  return images;
}

function mimeTypeFromDataUrl(dataUrl: string): ImageMimeType {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(dataUrl);
  const mimeType = match?.[1];
  if (mimeType && isImageMimeType(mimeType)) {
    return mimeType;
  }
  return "image/png";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const SPLIT_SYSTEM_PROMPT = `你是考卷拆題助手。請閱讀全部頁面照片，依頁碼與題號拆成單題。
先排頁序，再由左欄上到下、右欄上到下，然後下一頁。
跨欄或跨頁的同一題必須合成一題，regions 依閱讀順序列出每一塊。
若題目看起來被切斷且後續還沒拍到，completeness 設為 missing-continuation，否則設為 complete。
輸出 JSON：{"problems":[{"id":"q35","questionNumber":35,"extractedText":"...","completeness":"complete","regions":[{"photoIndex":0,"rect":{"x":0,"y":0,"width":1,"height":1}}]}]}
photoIndex 是輸入照片的順序，從 0 開始。rect 用 0 到 1 的相對座標。不要解題。`;

const SPLIT_SCHEMA = {
  type: "OBJECT",
  properties: {
    problems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          questionNumber: { type: "NUMBER" },
          extractedText: { type: "STRING" },
          completeness: {
            type: "STRING",
            enum: ["complete", "missing-continuation"],
          },
          regions: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                photoIndex: { type: "NUMBER" },
                rect: {
                  type: "OBJECT",
                  properties: {
                    x: { type: "NUMBER" },
                    y: { type: "NUMBER" },
                    width: { type: "NUMBER" },
                    height: { type: "NUMBER" },
                  },
                  required: ["x", "y", "width", "height"],
                },
              },
              required: ["photoIndex", "rect"],
            },
          },
        },
        required: [
          "questionNumber",
          "extractedText",
          "completeness",
          "regions",
        ],
      },
    },
  },
  required: ["problems"],
};

function buildSplitUserPrompt(photoCount: number): string {
  return `這裡有 ${photoCount} 張考卷照片，請拆成單題並標出每一塊的位置。`;
}

function attachPhotoIds(
  raw: unknown,
  photos: SplitProblemsRequest["photos"],
): unknown {
  if (!isRecord(raw) || !Array.isArray(raw.problems)) {
    return raw;
  }
  return {
    problems: raw.problems.map((problem) => {
      if (!isRecord(problem) || !Array.isArray(problem.regions)) {
        return problem;
      }
      return {
        ...problem,
        regions: problem.regions.map((region) => {
          if (!isRecord(region)) {
            return region;
          }
          if (typeof region.photoId === "string") {
            return region;
          }
          const photoIndex = region.photoIndex;
          const photoId =
            typeof photoIndex === "number" && Number.isInteger(photoIndex)
              ? (photos[photoIndex]?.id ?? "")
              : "";
          return {
            ...region,
            photoId,
          };
        }),
      };
    }),
  };
}
