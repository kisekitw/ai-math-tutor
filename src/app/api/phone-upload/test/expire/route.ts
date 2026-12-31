import {
  createRelayClock,
  expirePhoneUploadSessionForTest,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function POST(request: Request) {
  if (process.env.TUTOR_TEST_MODE !== "1") {
    return Response.json({ error: "找不到這個上傳工作階段。" }, { status: 404 });
  }
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "找不到這個上傳工作階段。" }, { status: 400 });
  }
  const token =
    typeof raw === "object" && raw !== null && "token" in raw
      ? raw.token
      : undefined;
  const result = await expirePhoneUploadSessionForTest(
    resolved.store,
    token,
    createRelayClock().nowMs(),
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json({ ok: true });
}
