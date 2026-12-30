import { afterEach, describe, expect, test, vi } from "vitest";
import {
  GeminiTutorProvider,
  MockTutorProvider,
  resolveTutorProvider,
  toStudentFacingError,
} from "./provider";
import type { GuideRequest, ImportProblemRequest } from "./types";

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

  test("marks conceptStuck when the student wants to stop", async () => {
    const provider = new MockTutorProvider();
    const guidance = await provider.guide({
      ...baseRequest,
      studentText: "這題不想了",
    });
    expect(guidance.suggestedOutcome).toBe("conceptStuck");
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

function requestedModel(fetchMock: ReturnType<typeof vi.fn>): string {
  const url = String(fetchMock.mock.calls[0]?.[0] ?? "");
  const match = /\/models\/([^/:]+):generateContent/.exec(url);
  return match?.[1] ?? "";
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
      expect(logged?.[1]).toEqual({
        model: "gemini-3.5-flash-lite",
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
  });
});
