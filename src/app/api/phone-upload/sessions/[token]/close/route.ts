import {
  closePhoneUploadSession,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }
  const { token } = await context.params;
  const result = await closePhoneUploadSession(resolved.store, token);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json({ ok: true });
}
