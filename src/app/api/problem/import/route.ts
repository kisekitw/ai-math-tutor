import { resolveTutorProvider } from "@/lib/tutor/provider";
import { parseImportProblemRequest } from "@/lib/tutor/schema";

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "請上傳數學題圖片。" }, { status: 400 });
  }

  const parsed = parseImportProblemRequest(raw);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const resolved = resolveTutorProvider();
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: resolved.status });
  }

  try {
    const problem = await resolved.provider.importProblem(parsed.value);
    return Response.json({ problem });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "題目匯入失敗，請再試一次。";
    return Response.json({ error: message }, { status: 502 });
  }
}
