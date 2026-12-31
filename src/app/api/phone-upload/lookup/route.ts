import {
  createRelayClock,
  lookupPhoneUploadShortCode,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function POST(request: Request) {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { error: "找不到這個短碼，請再確認一次。" },
      { status: 400 },
    );
  }

  const shortCode =
    typeof raw === "object" && raw !== null && "shortCode" in raw
      ? raw.shortCode
      : undefined;
  const result = await lookupPhoneUploadShortCode(
    resolved.store,
    shortCode,
    createRelayClock().nowMs(),
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json(result);
}
