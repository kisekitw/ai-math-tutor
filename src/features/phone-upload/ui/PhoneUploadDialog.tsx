"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { ImageMimeType } from "@/features/shared/domain";
import { NO_PHOTOS_YET_MESSAGE } from "../domain/session";
import { prepareReceivedPhonePhoto } from "./prepare-phone-photo";
import {
  clearRememberedPhoneUploadSession,
  readRememberedPhoneUploadSession,
  writeRememberedPhoneUploadSession,
} from "./phone-upload-session-storage";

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

type DialogPhase =
  | { kind: "loading" }
  | { kind: "resume"; session: CreatedSessionResponse; count: number }
  | { kind: "open"; session: CreatedSessionResponse }
  | { kind: "close-prompt"; session: CreatedSessionResponse; count: number };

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

function isPhotoMeta(value: unknown): value is { id: string } {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return typeof (value as { id?: unknown }).id === "string";
}

function isReceivedPhoto(value: unknown): value is ReceivedPhonePhoto {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    (record.mimeType === "image/png" ||
      record.mimeType === "image/jpeg" ||
      record.mimeType === "image/webp") &&
    typeof record.imageDataUrl === "string"
  );
}

async function renderQr(uploadPath: string) {
  const uploadUrl = `${window.location.origin}${uploadPath}`;
  return QRCode.toString(uploadUrl, {
    type: "svg",
    margin: 1,
    width: 192,
  });
}

async function createSession(): Promise<CreatedSessionResponse | null> {
  const response = await fetch("/api/phone-upload/sessions", { method: "POST" });
  const payload: unknown = await response.json();
  if (!response.ok || !isCreatedSession(payload)) {
    return null;
  }
  return payload;
}

async function listSessionPhotos(
  token: string,
  includeBytes = false,
  knownIds: string[] = [],
) {
  const params = new URLSearchParams();
  if (includeBytes) {
    params.set("bytes", "1");
  }
  if (knownIds.length > 0) {
    params.set("known", knownIds.join(","));
  }
  const suffix = params.size > 0 ? `?${params.toString()}` : "";
  const response = await fetch(`/api/phone-upload/sessions/${token}${suffix}`);
  const payload: unknown = await response.json();
  if (!response.ok || typeof payload !== "object" || payload === null) {
    return [];
  }
  const photosValue = (payload as { photos?: unknown }).photos;
  if (!Array.isArray(photosValue)) {
    return [];
  }
  return photosValue;
}

async function closeSession(token: string) {
  await fetch(`/api/phone-upload/sessions/${token}/close`, {
    method: "POST",
  }).catch(() => undefined);
}

export type PhoneUploadBatch = {
  photos: ReceivedPhonePhoto[];
  sessionToken: string;
};

export function PhoneUploadDialog({
  onClose,
  onPickPhoto,
  onAutoSplit,
}: {
  onClose: () => void;
  onPickPhoto: (
    photo: ReceivedPhonePhoto,
    batch: PhoneUploadBatch,
  ) => void;
  onAutoSplit?: (batch: PhoneUploadBatch) => void;
}) {
  const [phase, setPhase] = useState<DialogPhase>({ kind: "loading" });
  const [qrSvg, setQrSvg] = useState("");
  const [photos, setPhotos] = useState<ReceivedPhonePhoto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null);
  const [refreshDisabled, setRefreshDisabled] = useState(false);

  async function openSession(session: CreatedSessionResponse) {
    const svg = await renderQr(session.uploadPath);
    writeRememberedPhoneUploadSession(session);
    setError(null);
    setEmptyMessage(null);
    setPhotos([]);
    setQrSvg(svg);
    setPhase({ kind: "open", session });
  }

  async function startFreshSession(previousToken?: string) {
    if (previousToken) {
      await closeSession(previousToken);
    }
    clearRememberedPhoneUploadSession();
    const created = await createSession();
    if (!created) {
      setError("無法建立手機上傳，請再試一次。");
      setPhase({ kind: "loading" });
      return;
    }
    await openSession(created);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const remembered = readRememberedPhoneUploadSession();
      if (remembered) {
        const metas = await listSessionPhotos(remembered.token);
        if (cancelled) {
          return;
        }
        const resumePhotos = metas.filter(isPhotoMeta);
        if (resumePhotos.length > 0) {
          setPhase({
            kind: "resume",
            session: remembered,
            count: resumePhotos.length,
          });
          return;
        }
      }
      const created = await createSession();
      if (cancelled) {
        return;
      }
      if (!created) {
        setError("無法建立手機上傳，請再試一次。");
        return;
      }
      await openSession(created);
    })().catch(() => {
      if (!cancelled) {
        setError("無法建立手機上傳，請再試一次。");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshPhotos(session: CreatedSessionResponse) {
    setRefreshDisabled(true);
    window.setTimeout(() => {
      setRefreshDisabled(false);
    }, 2000);
    const previous = new Map(photos.map((photo) => [photo.id, photo]));
    const loaded = (await listSessionPhotos(
      session.token,
      true,
      photos.map((photo) => photo.id),
    )).flatMap((photo) => {
      if (isReceivedPhoto(photo)) {
        return [photo];
      }
      if (isPhotoMeta(photo)) {
        const kept = previous.get(photo.id);
        return kept ? [kept] : [];
      }
      return [];
    });
    setPhotos(loaded);
    setEmptyMessage(loaded.length === 0 ? NO_PHOTOS_YET_MESSAGE : null);
  }

  async function requestClose(session: CreatedSessionResponse) {
    const metas = (await listSessionPhotos(session.token)).filter(isPhotoMeta);
    const shown = new Set(photos.map((photo) => photo.id));
    const unfetched = metas.filter((photo) => !shown.has(photo.id));
    if (unfetched.length > 0) {
      setPhase({ kind: "close-prompt", session, count: unfetched.length });
      return;
    }
    await closeSession(session.token);
    clearRememberedPhoneUploadSession();
    onClose();
  }

  async function preparedBatch(
    session: CreatedSessionResponse,
  ): Promise<PhoneUploadBatch> {
    const prepared = [];
    for (const photo of photos) {
      const next = await prepareReceivedPhonePhoto(photo);
      prepared.push({ ...photo, ...next });
    }
    return { photos: prepared, sessionToken: session.token };
  }

  async function pickPhoto(
    session: CreatedSessionResponse,
    photo: ReceivedPhonePhoto,
  ) {
    const batch = await preparedBatch(session);
    const selected =
      batch.photos.find((item) => item.id === photo.id) ?? batch.photos[0];
    if (!selected) {
      return;
    }
    onPickPhoto(selected, batch);
  }

  async function autoSplit(session: CreatedSessionResponse) {
    const batch = await preparedBatch(session);
    onAutoSplit?.(batch);
  }

  const session =
    phase.kind === "open" || phase.kind === "close-prompt" ? phase.session : null;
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
        {phase.kind === "resume" ? (
          <>
            <p className="mt-4 text-base">上次還有 {phase.count} 張照片沒收</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
                onClick={() => {
                  void (async () => {
                    await openSession(phase.session);
                    await refreshPhotos(phase.session);
                  })();
                }}
              >
                收下來
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                onClick={() => void startFreshSession(phase.session.token)}
              >
                不要，開新的 QR
              </button>
            </div>
          </>
        ) : (
          <>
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
                <p className="mt-3 text-center text-sm text-[var(--ink-soft)]">
                  短碼
                </p>
                <p
                  className="text-center text-3xl font-medium tracking-[0.3em]"
                  data-testid="phone-upload-short-code"
                >
                  {session.shortCode}
                </p>
                <p className="sr-only">{uploadUrl}</p>
                <button
                  type="button"
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[6px] border border-[var(--border)] px-4"
                  disabled={refreshDisabled}
                  onClick={() => void refreshPhotos(session)}
                >
                  🔄 重新整理
                </button>
              </>
            ) : (
              <p className="mt-4 text-sm text-[var(--ink-soft)]">正在產生 QR 碼…</p>
            )}
            {photos.length > 0 ? (
              <>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                  onClick={() =>
                    session && photos[0]
                      ? void pickPhoto(session, photos[0])
                      : undefined
                  }
                >
                  自己框題
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
                  onClick={() => (session ? void autoSplit(session) : undefined)}
                >
                  全部自動拆成單題
                </button>
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-3">
                {photos.map((photo, index) => (
                  <li key={photo.id}>
                    <button
                      type="button"
                      className="w-full overflow-hidden rounded-[6px] border border-[var(--border)]"
                      data-testid={`phone-received-photo-${index + 1}`}
                      onClick={() =>
                        session ? void pickPhoto(session, photo) : undefined
                      }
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
              </>
            ) : (
              <p className="mt-4 text-center text-sm text-[var(--ink-soft)]">
                {emptyMessage ?? "傳好照片後，按重新整理收取。"}
              </p>
            )}
            {phase.kind === "close-prompt" ? (
              <div className="mt-4 rounded-[6px] border border-[var(--border)] px-3 py-3">
                <p>還有 {phase.count} 張照片沒收，要先收嗎？</p>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
                    onClick={() => {
                      setPhase({ kind: "open", session: phase.session });
                      void refreshPhotos(phase.session);
                    }}
                  >
                    收下來
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                    onClick={() => {
                      void (async () => {
                        await closeSession(phase.session.token);
                        clearRememberedPhoneUploadSession();
                        onClose();
                      })();
                    }}
                  >
                    不用，關閉
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] border border-[var(--border)] px-4"
                  onClick={() => void startFreshSession(session?.token)}
                >
                  重新產生 QR
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
                  onClick={() =>
                    session ? void requestClose(session) : onClose()
                  }
                >
                  關閉
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
