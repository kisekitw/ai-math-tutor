import {
  createRelayClock,
  resolvePhotoRelayStore,
  submitPhoneUploadPhoto,
  PHONE_UPLOAD_REQUIRED_MESSAGE,
} from "@/features/phone-upload/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const resolved = resolvePhotoRelayStore(process.env);
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: PHONE_UPLOAD_REQUIRED_MESSAGE }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: PHONE_UPLOAD_REQUIRED_MESSAGE }, { status: 400 });
  }

  const { token } = await context.params;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await submitPhoneUploadPhoto(
    resolved.store,
    createRelayClock(),
    token,
    { mimeType: file.type, bytes, sequence: form.get("sequence") },
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }
  return Response.json({ ok: true });
}
