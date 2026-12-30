import {
  buildGuideUserPrompt,
  buildImportUserPrompt,
  IMPORT_SYSTEM_PROMPT,
  SOCRATIC_SYSTEM_PROMPT,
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

const GEMINI_MODEL = "gemini-2.5-flash";

export function resolveTutorProvider(
  env: NodeJS.ProcessEnv = process.env,
): ProviderResolution {
  if (env.TUTOR_TEST_MODE === "1") {
    return { ok: true, provider: new MockTutorProvider() };
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    return { ok: true, provider: new GeminiTutorProvider(apiKey) };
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

    if (latest.includes("這題不想了")) {
      return {
        observation: "你願意先停下來，這沒有關係。我們可以之後再回來練同一類題目。",
        hintQuestion: "如果之後重看這題，你想先確認題目在問什麼嗎？",
        nextMicroStep: "先把題目要求圈起來，不必急著算出答案。",
        isSolved: false,
        suggestedOutcome: "conceptStuck",
      };
    }

    if (latest.includes("給我提示") || latest.includes("舉個例子")) {
      return {
        observation: "你先停下來要提示，這表示你正在檢查自己卡在哪一步。",
        hintQuestion: "等式兩邊要保持相等，你覺得可以先對兩邊做哪一件相同的事？",
        nextMicroStep: "先想常數項，但先不要寫出未知數的最後數值。",
        isSolved: false,
      };
    }

    if (hasSolvingStep(latest)) {
      return {
        observation: "你寫出了自己的下一步推理，而且有對照原本的等式。",
        hintQuestion: "你要不要把目前得到的關係代回原式，確認兩邊仍然相等？",
        nextMicroStep: "用代入檢查後，再決定要不要繼續化簡。",
        isSolved: true,
        suggestedOutcome: "correct",
      };
    }

    if (studentTurns.length >= 1) {
      return {
        observation: "你有繼續說明想法，但還沒寫出可以檢查的下一步算式。",
        hintQuestion: "如果先處理常數項，等式兩邊要一起做什麼？",
        nextMicroStep: "把你準備對兩邊做的運算寫成一行算式。",
        isSolved: false,
      };
    }

    return {
      observation: "你已經把計算過程寫在紙上，而且有先處理等式兩邊的關係，這一步是對的。",
      hintQuestion: "接下來要讓未知數單獨留在一邊，你覺得應該先對等式兩邊做哪一件相同的事？",
      nextMicroStep: "先想辦法消去常數項，但先不要急著寫出最後的數值。",
      isSolved: false,
    };
  }
}

export class GeminiTutorProvider implements TutorProvider {
  constructor(private readonly apiKey: string) {}

  async importProblem(request: ImportProblemRequest): Promise<ProblemAsset> {
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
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

    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      systemPrompt: SOCRATIC_SYSTEM_PROMPT,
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

async function generateGeminiJson(input: {
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  images: GeminiImage[];
  schema: Record<string, unknown>;
}): Promise<unknown> {
  const parts: Array<Record<string, unknown>> = [{ text: input.userPrompt }];
  for (const image of input.images) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: stripDataUrlPrefix(image.dataUrl),
      },
    });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": input.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: input.systemPrompt }],
        },
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: input.schema,
        },
      }),
    },
  );

  if (!response.ok) {
    throw new Error("家教服務暫時無法使用，請稍後再試。");
  }

  const payload: unknown = await response.json();
  const text = readGeminiText(payload);
  try {
    const parsedJson: unknown = JSON.parse(stripJsonFence(text));
    return parsedJson;
  } catch {
    throw new Error(MODEL_RESPONSE_MESSAGE);
  }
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
