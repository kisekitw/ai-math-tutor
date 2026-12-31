import {
  createPhoneUploadSession,
  createRelayClock,
  resolvePhotoRelayStore,
} from "@/features/phone-upload/server";

export async function POST() {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }
  const session = await createPhoneUploadSession(
    resolved.store,
    createRelayClock(),
  );
  return Response.json(session);
}
