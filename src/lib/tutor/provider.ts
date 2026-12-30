import {
  buildGuideUserPrompt,
  buildImportUserPrompt,
  IMPORT_SYSTEM_PROMPT,
  SOCRATIC_SYSTEM_PROMPT,
  WORKED_SOLUTION_SYSTEM_PROMPT,
  studentGaveUp,
} from "./prompts";
import {
  MODEL_RESPONSE_MESSAGE,
  parseImportedProblem,
  parseSocraticGuidance,
} from "./schema";
import type {
  GuideRequest,
  ImportProblemRequest,
  ProblemAsset,
  SocraticGuidance,
} from "./types";

export const TUTOR_UNCONFIGURED_MESSAGE =
  "尚未設定家教服務。請在伺服器設定 GEMINI_API_KEY，或啟用 TUTOR_TEST_MODE=1。";

export type TutorProvider = {
  importProblem: (request: ImportProblemRequest) => Promise<ProblemAsset>;
  guide: (request: GuideRequest) => Promise<SocraticGuidance>;
};

export type ProviderResolution =
  | { ok: true; provider: TutorProvider }
  | { ok: false; status: 503; error: string };

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.8-flash";
export const DEFAULT_GEMINI_RETRY_BACKOFF_MS = 800;

export type GeminiTutorOptions = {
  fallbackModel?: string;
  retryBackoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

export function resolveTutorProvider(
  env: NodeJS.ProcessEnv = process.env,
): ProviderResolution {
  if (env.TUTOR_TEST_MODE === "1") {
    return { ok: true, provider: new MockTutorProvider() };
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    const fallbackModel =
      env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_GEMINI_FALLBACK_MODEL;
    const retryBackoffMs =
      env.NODE_ENV === "test" || env.VITEST ? 0 : DEFAULT_GEMINI_RETRY_BACKOFF_MS;
    return {
      ok: true,
      provider: new GeminiTutorProvider(apiKey, model, {
        fallbackModel,
        retryBackoffMs,
      }),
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

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const studentTurns = request.turns.filter((turn) => turn.role === "student");
    const latest = request.studentText;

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

    if (latest.includes("舉個例子")) {
      return {
        observation: "先看一題像的：□ + 3 = 11，我們會先用 11 減 3。",
        hintQuestion: "換回這題 2x + 3 = 11，兩邊要先一起怎麼算？",
        nextMicroStep: "",
        isSolved: false,
      };
    }

    if (latest.includes("給我提示")) {
      return {
        observation: "左邊現在是 2x + 3。",
        hintQuestion: "如果只想留下 2x，你會先把哪個數字消掉？",
        nextMicroStep: "",
        isSolved: false,
      };
    }

    if (hasSolvingStep(latest)) {
      return {
        observation: "兩邊先減 3 得到 2x = 8，這步對了。",
        hintQuestion: "接下來要把 2x 變成一個 x，兩邊要一起怎麼算？",
        nextMicroStep: "",
        isSolved: true,
        suggestedOutcome: "correct",
      };
    }

    if (studentTurns.length >= 1) {
      return {
        observation: "先把你想對兩邊做的運算寫一行在計算紙上。",
        hintQuestion: "左邊多出來的 +3 要怎麼拿掉？",
        nextMicroStep: "",
        isSolved: false,
      };
    }

    return {
      observation: "看到你的算式了。",
      hintQuestion: "現在左邊有 2x 和 +3，想讓左邊只留 x，你打算先動哪一個？",
      nextMicroStep: "",
      isSolved: false,
    };
  }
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

  async guide(request: GuideRequest): Promise<SocraticGuidance> {
    const images = [
      {
        mimeType: request.problem.mimeType,
        dataUrl: request.problem.imageDataUrl,
      },
    ];
    if (request.canvasSnapshotDataUrl) {
      images.push({
        mimeType: "image/png",
        dataUrl: request.canvasSnapshotDataUrl,
      });
    }

    const gaveUp = studentGaveUp(request.studentText);
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      fallbackModel: this.fallbackModel,
      retryBackoffMs: this.retryBackoffMs,
      sleep: this.sleep,
      systemPrompt: gaveUp
        ? WORKED_SOLUTION_SYSTEM_PROMPT
        : SOCRATIC_SYSTEM_PROMPT,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
