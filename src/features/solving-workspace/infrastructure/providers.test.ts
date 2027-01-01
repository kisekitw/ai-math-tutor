import { afterEach, describe, expect, test, vi } from "vitest";
import {
  AnthropicTutorProvider,
  DEFAULT_GEMINI_FALLBACK_MODEL,
  DEFAULT_GEMINI_MODEL,
  GeminiTutorProvider,
  MockTutorProvider,
  OpenAITutorProvider,
  listAvailableModels,
  resolveTutorProvider,
  toStudentFacingError,
} from "./providers";
import { formatTutorTurnText } from "../domain/prompts";
import type { GuideRequest, ImportProblemRequest } from "@/features/shared/domain";

const baseRequest: GuideRequest = {
  problem: {
    imageDataUrl: "data:image/png;base64,aaa",
    mimeType: "image/png",
    extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
    topic: "一元一次方程式",
  },
  turns: [],
  studentText: "我把計算紙上的步驟送給老師看。",
};

describe("MockTutorProvider", () => {
  test("keeps the session in progress after a hint request", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      turns: [
        {
          id: "s1",
          role: "student",
          text: "我把計算紙上的步驟送給老師看。",
          createdAt: "2026-12-30T00:00:00.000Z",
        },
      ],
      studentText: "給我提示",
    });
    expect(guidance.isSolved).toBe(false);
    expect(guidance.suggestedOutcome).toBeUndefined();
    expect(guidance.observation).toBe("左邊現在是 2x + 3。");
    expect(guidance.nextMicroStep).toBe("");
  });

  test("gives a distinct example reply", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "舉個例子",
    });
    expect(guidance.observation).toContain("□ + 3 = 11");
    expect(guidance.nextMicroStep).toBe("");
  });

  test("gives the worked solution and marks conceptStuck when the student gives up", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "這題不想了",
    });
    const reply = formatTutorTurnText(guidance);
    expect(guidance.suggestedOutcome).toBe("conceptStuck");
    expect(guidance.isSolved).toBe(false);
    expect(reply).toContain("2x = 8");
    expect(reply).toContain("x = 4");
    expect(reply).not.toContain("學生表示");
  });

  test("hint and example replies still hide the final answer", async () => {
    const provider = new MockTutorProvider();
    for (const studentText of ["給我提示", "舉個例子"]) {
      const guidance = await provider.guide({
        ...baseRequest,
        studentText,
      });
      const reply = formatTutorTurnText(guidance);
      expect(guidance.suggestedOutcome).toBeUndefined();
      expect(reply).not.toContain("x = 4");
    }
  });

  test("steers off-topic chatter back to the math problem", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "你喜歡看什麼動漫？",
    });
    const reply = formatTutorTurnText(guidance);
    expect(reply).toContain("這題先專心算數學");
    expect(reply).not.toContain("x = 4");
    expect(guidance.isSolved).toBe(false);
  });

  test("adds funny classmate flavor without leaking the answer", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "給我提示",
      settings: {
        grade: "G6",
        guidanceMode: "standard",
        persona: "funnyClassmate",
      },
    });
    expect(guidance.observation.startsWith("嘿，")).toBe(true);
    expect(formatTutorTurnText(guidance)).not.toContain("x = 4");
  });

  test("challenge mode gives a higher-level hint", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "給我提示",
      settings: {
        grade: "G6",
        guidanceMode: "challenge",
        persona: "warmSenior",
      },
    });
    expect(guidance.hintQuestion).toContain("最關鍵的一步");
    expect(formatTutorTurnText(guidance)).not.toContain("x = 4");
  });

  test("marks correct only after a real solving step", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      turns: [
        {
          id: "s1",
          role: "student",
          text: "我把計算紙上的步驟送給老師看。",
          createdAt: "2026-12-30T00:00:00.000Z",
        },
      ],
      studentText: "兩邊先減 3，得到 2x = 8。",
    });
    expect(guidance.suggestedOutcome).toBe("correct");
  });

  test("falls back to one problem per photo when fixture sizes are absent", async () => {
    const provider = new MockTutorProvider();
    const problems = await provider.splitProblems({
      photos: [
        {
          id: "ordinary",
          mimeType: "image/png",
          imageDataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          uploadIndex: 0,
          pageNumber: null,
        },
      ],
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]?.id).toBe("photo-ordinary");
    expect(problems[0]?.questionNumber).toBe(1);
  });
});

describe("listAvailableModels", () => {
  test("returns three mock models in test mode", () => {
    expect(listAvailableModels({ NODE_ENV: "test", TUTOR_TEST_MODE: "1" })).toEqual({
      models: [
        { id: "mock-gemini", provider: "mock", label: "Gemini 3.5 Flash-Lite" },
        { id: "mock-openai", provider: "mock", label: "ChatGPT (GPT-4o)" },
        { id: "mock-anthropic", provider: "mock", label: "Claude Sonnet" },
      ],
      defaultModelId: "mock-gemini",
    });
  });

  test("lists only configured providers and never includes keys", () => {
    const listed = listAvailableModels({
      NODE_ENV: "test",
      GEMINI_API_KEY: "secret-gemini",
      OPENAI_API_KEY: "secret-openai",
    });
    expect(listed.models.map((model) => model.provider)).toEqual([
      "gemini",
      "openai",
    ]);
    expect(JSON.stringify(listed)).not.toContain("secret-gemini");
    expect(JSON.stringify(listed)).not.toContain("secret-openai");
    expect(listed.defaultModelId).toBe("gemini-3.5-flash-lite");
  });
});

describe("resolveTutorProvider routing", () => {
  test("falls back to the first configured provider when the requested model is stale", async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);

    const resolved = resolveTutorProvider(
      {
        NODE_ENV: "test",
        GEMINI_API_KEY: TEST_API_KEY,
        OPENAI_API_KEY: "openai-key",
      },
      "missing-model",
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }
    await resolved.provider.importProblem(importRequest);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "generativelanguage.googleapis.com",
    );
    vi.unstubAllGlobals();
  });

  test("routes to OpenAI when that model is requested", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
                  topic: "一元一次方程式",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const resolved = resolveTutorProvider(
      {
        NODE_ENV: "test",
        GEMINI_API_KEY: TEST_API_KEY,
        OPENAI_API_KEY: "openai-key",
        OPENAI_MODEL: "gpt-4o-mini",
      },
      "gpt-4o-mini",
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }
    await resolved.provider.importProblem(importRequest);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://api.openai.com/v1/chat/completions",
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      response_format?: { type?: string };
    };
    expect(body.response_format?.type).toBe("json_object");
    vi.unstubAllGlobals();
  });
});

describe("OpenAITutorProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("maps HTTP 401 to a Traditional Chinese error without logging the key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "invalid api key" } }), {
        status: 401,
        statusText: "Unauthorized",
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const provider = new OpenAITutorProvider("openai-secret-key");
    await expect(provider.importProblem(importRequest)).rejects.toThrow(
      "OpenAI API 金鑰無效或權限不足，請檢查伺服器設定的 OPENAI_API_KEY。",
    );
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("openai-secret-key");
  });
});

describe("AnthropicTutorProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("parses a JSON text block from the messages API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            {
              type: "text",
              text: JSON.stringify({
                extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
                topic: "一元一次方程式",
              }),
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new AnthropicTutorProvider("anthropic-key");
    await expect(provider.importProblem(importRequest)).resolves.toMatchObject({
      topic: "一元一次方程式",
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://api.anthropic.com/v1/messages",
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      messages?: Array<{ content?: Array<{ type?: string; source?: { type?: string } }> }>;
    };
    expect(body.messages?.[0]?.content?.[1]?.type).toBe("image");
    expect(body.messages?.[0]?.content?.[1]?.source?.type).toBe("base64");
  });

  test("maps HTTP 429 to a Traditional Chinese error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "rate limited" } }), {
        status: 429,
        statusText: "Too Many Requests",
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const provider = new AnthropicTutorProvider("anthropic-key");
    await expect(provider.importProblem(importRequest)).rejects.toThrow(
      "目前 AI 服務請求已達配額上限，請稍後再試。",
    );
  });
});

test("English network errors become a Traditional Chinese fallback", () => {
  expect(toStudentFacingError(new Error("fetch failed"), "題目匯入失敗，請再試一次。")).toBe(
    "題目匯入失敗，請再試一次。",
  );
});

const importRequest: ImportProblemRequest = {
  imageDataUrl: "data:image/png;base64,aaa",
  mimeType: "image/png",
};

const TEST_API_KEY = "test-gemini-key-do-not-log";

function geminiSuccessResponse(): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  extractedText: "解方程式：2x + 3 = 11。請寫出計算過程。",
                  topic: "一元一次方程式",
                }),
              },
            ],
          },
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function geminiErrorResponse(
  status: number,
  statusText: string,
  body: unknown,
): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    statusText,
    headers: { "Content-Type": "application/json" },
  });
}

function requestedModel(fetchMock: ReturnType<typeof vi.fn>, callIndex = 0): string {
  const url = String(fetchMock.mock.calls[callIndex]?.[0] ?? "");
  const match = /\/models\/([^/:]+):generateContent/.exec(url);
  return match?.[1] ?? "";
}

function geminiUnavailableResponse(): Response {
  return geminiErrorResponse(503, "Service Unavailable", {
    error: {
      code: 503,
      message: "This model is currently experiencing high demand",
      status: "UNAVAILABLE",
    },
  });
}

function instantRetryProvider(
  fallbackModel = DEFAULT_GEMINI_FALLBACK_MODEL,
): GeminiTutorProvider {
  return new GeminiTutorProvider(TEST_API_KEY, DEFAULT_GEMINI_MODEL, {
    fallbackModel,
    retryBackoffMs: 0,
    sleep: async () => {},
  });
}

describe("GeminiTutorProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("calls gemini-3.5-flash-lite by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);

    const resolved = resolveTutorProvider({
      NODE_ENV: "test",
      GEMINI_API_KEY: TEST_API_KEY,
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    await resolved.provider.importProblem(importRequest);
    expect(requestedModel(fetchMock)).toBe("gemini-3.5-flash-lite");
  });

  test("uses the GEMINI_MODEL environment override", async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);

    const resolved = resolveTutorProvider({
      NODE_ENV: "test",
      GEMINI_API_KEY: TEST_API_KEY,
      GEMINI_MODEL: "  gemini-3.8-flash  ",
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    await resolved.provider.importProblem(importRequest);
    expect(requestedModel(fetchMock)).toBe("gemini-3.8-flash");
  });

  test.each([
    {
      status: 401,
      statusText: "Unauthorized",
      message: "Gemini API 金鑰無效或權限不足，請檢查伺服器設定的 GEMINI_API_KEY。",
    },
    {
      status: 403,
      statusText: "Forbidden",
      message: "Gemini API 金鑰無效或權限不足，請檢查伺服器設定的 GEMINI_API_KEY。",
    },
    {
      status: 404,
      statusText: "Not Found",
      message: "指定的 Gemini 模型目前無法使用，請檢查 GEMINI_MODEL 設定。",
    },
    {
      status: 429,
      statusText: "Too Many Requests",
      message: "目前 AI 服務請求已達配額上限，請稍後再試。",
    },
    {
      status: 400,
      statusText: "Bad Request",
      message: "圖片或請求格式無法處理，請換一張清晰的題目圖片再試。",
    },
    {
      status: 500,
      statusText: "Internal Server Error",
      message: "家教服務暫時無法使用，請稍後再試（狀態碼 500）。",
    },
  ])(
    "maps HTTP $status to a Traditional Chinese error and logs without the API key",
    async ({ status, statusText, message }) => {
      const fetchMock = vi.fn().mockResolvedValue(
        geminiErrorResponse(status, statusText, {
          error: {
            code: status,
            message: `Gemini rejected the request with ${status}`,
            status: statusText.toUpperCase().replaceAll(" ", "_"),
          },
        }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const provider = new GeminiTutorProvider(TEST_API_KEY);
      await expect(provider.importProblem(importRequest)).rejects.toThrow(message);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged = errorSpy.mock.calls[0];
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(logged?.[1]).toEqual({
        model: "gemini-3.5-flash-lite",
        attempt: 1,
        status,
        statusText,
        detail: `${statusText.toUpperCase().replaceAll(" ", "_")}: Gemini rejected the request with ${status}`,
      });
      expect(JSON.stringify(logged)).not.toContain(TEST_API_KEY);
      expect(JSON.stringify(logged)).not.toContain("x-goog-api-key");
    },
  );

  test("maps Gemini API_KEY_INVALID on HTTP 400 to the key error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      geminiErrorResponse(400, "Bad Request", {
        error: {
          code: 400,
          message: "API key not valid. Please pass a valid API key.",
          status: "INVALID_ARGUMENT",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const provider = new GeminiTutorProvider(TEST_API_KEY);
    await expect(provider.importProblem(importRequest)).rejects.toThrow(
      "Gemini API 金鑰無效或權限不足，請檢查伺服器設定的 GEMINI_API_KEY。",
    );
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TEST_API_KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("retries the primary model after a transient 503, then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(geminiUnavailableResponse())
      .mockResolvedValueOnce(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sleep = vi.fn().mockResolvedValue(undefined);

    const provider = new GeminiTutorProvider(TEST_API_KEY, DEFAULT_GEMINI_MODEL, {
      retryBackoffMs: 0,
      sleep,
    });
    await expect(provider.importProblem(importRequest)).resolves.toMatchObject({
      topic: "一元一次方程式",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestedModel(fetchMock, 0)).toBe("gemini-3.5-flash-lite");
    expect(requestedModel(fetchMock, 1)).toBe("gemini-3.5-flash-lite");
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(0);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0]?.[1]).toEqual({
      model: "gemini-3.5-flash-lite",
      attempt: 1,
      status: 503,
      statusText: "Service Unavailable",
      detail: "UNAVAILABLE: This model is currently experiencing high demand",
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TEST_API_KEY);
  });

  test("falls back to gemini-3.8-flash after the primary model stays unavailable", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(geminiUnavailableResponse())
      .mockResolvedValueOnce(geminiUnavailableResponse())
      .mockResolvedValueOnce(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const provider = instantRetryProvider();
    await expect(provider.importProblem(importRequest)).resolves.toMatchObject({
      topic: "一元一次方程式",
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(requestedModel(fetchMock, 0)).toBe("gemini-3.5-flash-lite");
    expect(requestedModel(fetchMock, 1)).toBe("gemini-3.5-flash-lite");
    expect(requestedModel(fetchMock, 2)).toBe("gemini-3.8-flash");
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(errorSpy.mock.calls[1]?.[1]).toMatchObject({
      model: "gemini-3.5-flash-lite",
      attempt: 2,
      status: 503,
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TEST_API_KEY);
  });

  test("uses the GEMINI_FALLBACK_MODEL environment override", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(geminiUnavailableResponse())
      .mockResolvedValueOnce(geminiUnavailableResponse())
      .mockResolvedValueOnce(geminiSuccessResponse());
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const resolved = resolveTutorProvider({
      NODE_ENV: "test",
      GEMINI_API_KEY: TEST_API_KEY,
      GEMINI_FALLBACK_MODEL: "  gemini-3.8-flash-preview  ",
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    await resolved.provider.importProblem(importRequest);
    expect(requestedModel(fetchMock, 2)).toBe("gemini-3.8-flash-preview");
  });

  test.each([502, 504])(
    "retries and falls back on HTTP %s",
    async (status) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          geminiErrorResponse(status, "Gateway Error", {
            error: { code: status, message: "temporary", status: "UNAVAILABLE" },
          }),
        )
        .mockResolvedValueOnce(
          geminiErrorResponse(status, "Gateway Error", {
            error: { code: status, message: "temporary", status: "UNAVAILABLE" },
          }),
        )
        .mockResolvedValueOnce(geminiSuccessResponse());
      vi.stubGlobal("fetch", fetchMock);
      vi.spyOn(console, "error").mockImplementation(() => {});

      await expect(instantRetryProvider().importProblem(importRequest)).resolves.toMatchObject({
        topic: "一元一次方程式",
      });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(requestedModel(fetchMock, 2)).toBe("gemini-3.8-flash");
    },
  );

  test("guide uses the worked-solution prompt only after the student gives up", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        systemInstruction?: { parts?: Array<{ text?: string }> };
      };
      const systemPrompt = body.systemInstruction?.parts?.[0]?.text ?? "";
      const gaveUp = systemPrompt.includes("完整逐步解答");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify(
                      gaveUp
                        ? {
                            observation:
                              "沒關係，我們把這題一起看完。兩邊先減 3，得到 2x = 8。兩邊再除以 2。",
                            hintQuestion: "所以答案是 x = 4。",
                            nextMicroStep: "",
                            isSolved: false,
                            suggestedOutcome: "conceptStuck",
                          }
                        : {
                            observation: "看到你的算式了。",
                            hintQuestion: "你打算先動哪一個？",
                            nextMicroStep: "",
                            isSolved: false,
                          },
                    ),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = instantRetryProvider();
    const socratic = await provider.guide({
      ...baseRequest,
      studentText: "給我提示",
    });
    expect(socratic.hintQuestion).toBe("你打算先動哪一個？");
    expect(socratic.suggestedOutcome).toBeUndefined();

    const givenUp = await provider.guide({
      ...baseRequest,
      studentText: "這題不想了",
    });
    expect(givenUp.suggestedOutcome).toBe("conceptStuck");
    expect(formatTutorTurnText(givenUp)).toContain("x = 4");

    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      systemInstruction?: { parts?: Array<{ text?: string }> };
    };
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      systemInstruction?: { parts?: Array<{ text?: string }> };
    };
    expect(firstBody.systemInstruction?.parts?.[0]?.text).toContain("不可說出最終答案");
    expect(secondBody.systemInstruction?.parts?.[0]?.text).toContain("完整逐步解答");
  });

  test("guide sends every non-blank canvas page and the work photo", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      observation: "看到你的算式了。",
                      hintQuestion: "你打算先動哪一個？",
                      nextMicroStep: "",
                      isSolved: false,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await instantRetryProvider().guide({
      ...baseRequest,
      canvasSnapshotDataUrls: [
        "data:image/png;base64,cGFnZTE=",
        "data:image/png;base64,cGFnZTI=",
      ],
      typedAnswer: "x = 4",
      workPhotoDataUrl: "data:image/jpeg;base64,cGhvdG8=",
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      contents?: Array<{ parts?: Array<{ text?: string; inlineData?: { data?: string } }> }>;
    };
    const parts = body.contents?.[0]?.parts ?? [];
    expect(parts[0]?.text).toContain("學生輸入的答案：x = 4");
    expect(parts[0]?.text).toContain("學生附上了紙本算式照片");
    expect(parts.filter((part) => part.inlineData).map((part) => part.inlineData?.data)).toEqual([
      "aaa",
      "cGFnZTE=",
      "cGFnZTI=",
      "cGhvdG8=",
    ]);
  });

  test("does not fall back when the fallback model matches the primary model", async () => {
    const fetchMock = vi.fn().mockResolvedValue(geminiUnavailableResponse());
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      instantRetryProvider(DEFAULT_GEMINI_MODEL).importProblem(importRequest),
    ).rejects.toThrow("家教服務暫時無法使用，請稍後再試（狀態碼 503）。");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("splits a batch through Gemini vision instead of fixture image sizes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      problems: [
                        {
                          id: "q39",
                          questionNumber: 39,
                          extractedText: "39. 右欄下一題",
                          completeness: "complete",
                          regions: [
                            {
                              photoIndex: 1,
                              rect: { x: 0.52, y: 0.38, width: 0.42, height: 0.12 },
                            },
                          ],
                        },
                        {
                          id: "q35",
                          questionNumber: 35,
                          extractedText:
                            "35. 如下圖，鋪色部分的周長大約是多少公分？",
                          completeness: "missing-continuation",
                          regions: [
                            {
                              photoIndex: 0,
                              rect: { x: 0.05, y: 0.82, width: 0.9, height: 0.14 },
                            },
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const resolved = resolveTutorProvider({
      NODE_ENV: "test",
      GEMINI_API_KEY: TEST_API_KEY,
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    const problems = await resolved.provider.splitProblems({
      photos: [
        {
          id: "page-a",
          mimeType: "image/png",
          imageDataUrl: "data:image/png;base64,aaa",
          uploadIndex: 0,
          pageNumber: null,
        },
        {
          id: "page-b",
          mimeType: "image/png",
          imageDataUrl: "data:image/png;base64,bbb",
          uploadIndex: 1,
          pageNumber: null,
        },
      ],
    });

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "generativelanguage.googleapis.com",
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      contents?: Array<{
        parts?: Array<{ text?: string; inlineData?: { data?: string } }>;
      }>;
      generationConfig?: { responseSchema?: { required?: string[] } };
    };
    const parts = body.contents?.[0]?.parts ?? [];
    expect(parts.filter((part) => part.inlineData).map((part) => part.inlineData?.data)).toEqual([
      "aaa",
      "bbb",
    ]);
    expect(body.generationConfig?.responseSchema?.required).toEqual(["problems"]);
    expect(problems.map((problem) => problem.questionNumber)).toEqual([35, 39]);
    expect(problems[0]?.regions[0]?.photoId).toBe("page-a");
    expect(problems[0]?.completeness).toBe("missing-continuation");
    expect(problems[1]?.regions[0]?.photoId).toBe("page-b");
  });

  test("rejects a Gemini split region whose photoIndex is missing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      problems: [
                        {
                          id: "q35",
                          questionNumber: 35,
                          extractedText: "35.",
                          completeness: "complete",
                          regions: [
                            {
                              rect: { x: 0, y: 0, width: 1, height: 1 },
                            },
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      instantRetryProvider().splitProblems({
        photos: [
          {
            id: "page-a",
            mimeType: "image/png",
            imageDataUrl: "data:image/png;base64,aaa",
            uploadIndex: 0,
            pageNumber: null,
          },
        ],
      }),
    ).rejects.toThrow("家教回覆格式不正確，請再試一次。");
  });
});
