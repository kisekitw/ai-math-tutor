import { Suspense } from "react";
import { PhoneUploadScreen } from "@/features/phone-upload";

async function PhoneUploadTokenScreen({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PhoneUploadScreen token={token} />;
}

export default function PhoneUploadTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<p className="px-4 py-8">正在開啟上傳頁…</p>}>
      <PhoneUploadTokenScreen params={params} />
    </Suspense>
  );
}
