import {
  resolveTutorProvider,
  toStudentFacingError,
} from "@/lib/tutor/provider";
import { parseGuideRequest } from "@/lib/tutor/schema";

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "引導請求格式不正確。" }, { status: 400 });
  }

  const parsed = parseGuideRequest(raw);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const resolved = resolveTutorProvider(
    process.env,
    parsed.value.settings?.modelId,
  );
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: resolved.status });
  }

  try {
    const guidance = await resolved.provider.guide(parsed.value);
    return Response.json({ guidance });
  } catch (error) {
    return Response.json(
      {
        error: toStudentFacingError(error, "家教引導失敗，請再試一次。"),
      },
      { status: 502 },
    );
  }
}
