import { parseSplitProblemsRequest } from "@/features/problem-import/server";
import {
  resolveTutorProvider,
  toStudentFacingError,
} from "@/features/solving-workspace/server";

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "請上傳數學題圖片。" }, { status: 400 });
  }

  const parsed = parseSplitProblemsRequest(raw);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const resolved = resolveTutorProvider(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: resolved.status });
  }

  try {
    const problems = await resolved.provider.splitProblems(parsed.value);
    return Response.json({ problems });
  } catch (error) {
    return Response.json(
      {
        error: toStudentFacingError(error, "題目拆分失敗，請再試一次。"),
      },
      { status: 502 },
    );
  }
}
