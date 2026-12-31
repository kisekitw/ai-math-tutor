import {
  createRelayClock,
  fetchPhoneUploadPhotos,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }
  const { token } = await context.params;
  const includeBytes = new URL(request.url).searchParams.get("bytes") === "1";
  const result = await fetchPhoneUploadPhotos(
    resolved.store,
    token,
    createRelayClock().nowMs(),
    includeBytes,
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json(result);
}
