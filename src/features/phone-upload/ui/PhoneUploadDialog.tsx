"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { ImageMimeType } from "@/features/shared/domain";
import { prepareReceivedPhonePhoto } from "./prepare-phone-photo";

export type ReceivedPhonePhoto = {
  id: string;
  mimeType: ImageMimeType;
  imageDataUrl: string;
};

type CreatedSessionResponse = {
  token: string;
  shortCode: string;
  uploadPath: string;
};

function isCreatedSession(value: unknown): value is CreatedSessionResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.token === "string" &&
    typeof record.shortCode === "string" &&
    typeof record.uploadPath === "string"
  );
}

function isPhotoMeta(
  value: unknown,
): value is { id: string; mimeType: ImageMimeType } {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    (record.mimeType === "image/png" ||
      record.mimeType === "image/jpeg" ||
      record.mimeType === "image/webp")
  );
}

function isReceivedPhoto(value: unknown): value is ReceivedPhonePhoto {
  if (!isPhotoMeta(value)) {
    return false;
  }
  return typeof (value as { imageDataUrl?: unknown }).imageDataUrl === "string";
}

export function PhoneUploadDialog({
  onClose,
  onPickPhoto,
}: {
  onClose: () => void;
  onPickPhoto: (photo: ReceivedPhonePhoto) => void;
}) {
  const [session, setSession] = useState<CreatedSessionResponse | null>(null);
  const [qrSvg, setQrSvg] = useState("");
  const [photos, setPhotos] = useState<ReceivedPhonePhoto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const loadedPhotoIds = useRef(new Set<string>());

  async function startSession(previousToken?: string) {
    if (previousToken) {
      await fetch(`/api/phone-upload/sessions/${previousToken}/close`, {
        method: "POST",
      }).catch(() => undefined);
    }
    const response = await fetch("/api/phone-upload/sessions", { method: "POST" });
    const payload: unknown = await response.json();
    if (!response.ok || !isCreatedSession(payload)) {
      setError("無法建立手機上傳，請再試一次。");
      return;
    }
    const uploadUrl = `${window.location.origin}${payload.uploadPath}`;
    const svg = await QRCode.toString(uploadUrl, {
      type: "svg",
      margin: 1,
      width: 192,
    });
    setError(null);
    setExpired(false);
    setPhotos([]);
    loadedPhotoIds.current = new Set();
    setSession(payload);
    setQrSvg(svg);
  }

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/phone-upload/sessions", { method: "POST" })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (cancelled) {
          return;
        }
        if (!response.ok || !isCreatedSession(payload)) {
          setError("無法建立手機上傳，請再試一次。");
          return;
        }
        const uploadUrl = `${window.location.origin}${payload.uploadPath}`;
        const svg = await QRCode.toString(uploadUrl, {
          type: "svg",
          margin: 1,
          width: 192,
        });
        if (cancelled) {
          return;
        }
        loadedPhotoIds.current = new Set();
        setSession(payload);
        setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) {
          setError("無法建立手機上傳，請再試一次。");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session || expired) {
      return;
    }
    const token = session.token;
    let inFlight = false;
    const timerId = window.setInterval(() => {
      if (inFlight) {
        return;
      }
      inFlight = true;
      void fetch(`/api/phone-upload/sessions/${token}`)
        .then(async (response) => {
          const payload: unknown = await response.json();
          if (response.status === 410) {
            setExpired(true);
            setError("這個工作階段已過期，請重新產生 QR 碼。");
            return;
          }
          if (!response.ok || typeof payload !== "object" || payload === null) {
            return;
          }
          const photosValue = (payload as { photos?: unknown }).photos;
          if (!Array.isArray(photosValue)) {
            return;
          }
          const metas = photosValue.filter(
            (photo) => isPhotoMeta(photo) && !loadedPhotoIds.current.has(photo.id),
          );
          if (metas.length === 0) {
            return;
          }
          const loaded: ReceivedPhonePhoto[] = [];
          for (const meta of metas) {
            const photoResponse = await fetch(
              `/api/phone-upload/sessions/${token}/photos/${meta.id}`,
            );
            const photoPayload: unknown = await photoResponse.json();
            if (photoResponse.ok && isReceivedPhoto(photoPayload)) {
              loadedPhotoIds.current.add(photoPayload.id);
              loaded.push(photoPayload);
            }
          }
          if (loaded.length === 0) {
            return;
          }
          setPhotos((current) => {
            const seen = new Set(current.map((photo) => photo.id));
            return [
              ...current,
              ...loaded.filter((photo) => !seen.has(photo.id)),
            ];
          });
        })
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    }, 2000);
    return () => {
      window.clearInterval(timerId);
    };
  }, [session, expired]);

  async function closeDialog() {
    if (session) {
      await fetch(`/api/phone-upload/sessions/${session.token}/close`, {
        method: "POST",
      }).catch(() => undefined);
    }
    onClose();
  }

  async function pickPhoto(photo: ReceivedPhonePhoto) {
    if (session) {
      await fetch(`/api/phone-upload/sessions/${session.token}/close`, {
        method: "POST",
      }).catch(() => undefined);
    }
    const prepared = await prepareReceivedPhonePhoto(photo);
    onPickPhoto({ ...photo, ...prepared });
  }

  const uploadUrl = session
    ? `${typeof window === "undefined" ? "" : window.location.origin}${session.uploadPath}`
    : "";

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-[rgba(38,35,32,0.45)] px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-upload-title"
    >
      <div className="w-full max-w-md rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-5 py-5">
        <h2 id="phone-upload-title" className="text-xl font-medium">
          用手機拍照
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          用手機掃描 QR 碼，或輸入 6 碼短碼。這個工作階段 10 分鐘內有效。
        </p>
        {error ? (
          <p className="mt-3 text-[var(--bad)]" role="alert">
            {error}
          </p>
        ) : null}
        {session ? (
          <>
            <div
              className="mx-auto mt-4 flex h-48 w-48 items-center justify-center"
              data-testid="phone-upload-qr"
              data-upload-url={session.uploadPath}
              aria-label="手機上傳 QR 碼"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="mt-3 text-center text-sm text-[var(--ink-soft)]">短碼</p>
            <p
              className="text-center text-3xl font-medium tracking-[0.3em]"
              data-testid="phone-upload-short-code"
            >
              {session.shortCode}
            </p>
            <p className="sr-only">{uploadUrl}</p>
          </>
        ) : (
          <p className="mt-4 text-sm text-[var(--ink-soft)]">正在產生 QR 碼…</p>
        )}
        {photos.length > 0 ? (
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {photos.map((photo, index) => (
              <li key={photo.id}>
                <button
                  type="button"
                  className="w-full overflow-hidden rounded-[6px] border border-[var(--border)]"
                  data-testid={`phone-received-photo-${index + 1}`}
                  onClick={() => void pickPhoto(photo)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.imageDataUrl}
                    alt={`收到的照片 ${index + 1}`}
                    className="h-28 w-full object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-center text-sm text-[var(--ink-soft)]">
            等待手機傳來照片…
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
            onClick={() => void startSession(session?.token)}
          >
            重新產生 QR
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
            onClick={() => void closeDialog()}
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
}
