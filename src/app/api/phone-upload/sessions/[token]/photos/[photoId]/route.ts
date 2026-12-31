import {
  createRelayClock,
  readPhoneUploadPhoto,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string; photoId: string }> },
) {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }
  const { token, photoId } = await context.params;
  const result = await readPhoneUploadPhoto(
    resolved.store,
    token,
    photoId,
    createRelayClock().nowMs(),
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json(result.photo);
}
