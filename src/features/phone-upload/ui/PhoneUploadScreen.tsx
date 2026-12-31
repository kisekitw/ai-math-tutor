"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { PHONE_SENT_MESSAGE, SESSION_EXPIRED_MESSAGE } from "../domain/session";
import { PHONE_UPLOAD_MAX_BYTES } from "../domain/upload";
import { preparePhonePhoto } from "./prepare-phone-photo";
import { sendPhonePhotoBatch } from "./send-phone-photos";

export function PhoneUploadScreen({ token }: { token: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const albumRef = useRef<HTMLInputElement | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/phone-upload/sessions/${token}/status`)
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (cancelled) {
          return;
        }
        if (!response.ok) {
          const message =
            typeof payload === "object" &&
            payload !== null &&
            "error" in payload &&
            typeof payload.error === "string"
              ? payload.error
              : SESSION_EXPIRED_MESSAGE;
          setError(message);
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setError("無法開啟上傳頁，請再試一次。");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    if ((event.target.files?.length ?? 0) > 0) {
      setSent(false);
      setError(null);
    }
  }

  async function sendSelected(files: File[]) {
    if (files.length === 0) {
      setError("請選擇要傳到電腦的照片。");
      return;
    }
    const result = await sendPhonePhotoBatch(files, async (selected) => {
      const prepared = await preparePhonePhoto(selected);
      if (!prepared.ok) {
        return prepared;
      }
      sequenceRef.current += 1;
      const body = new FormData();
      body.set("file", prepared.file);
      body.set("sequence", String(sequenceRef.current));
      const response = await fetch(`/api/phone-upload/sessions/${token}/photos`, {
        method: "POST",
        body,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "照片傳送失敗，請再試一次。";
        return { ok: false, error: message };
      }
      return { ok: true };
    });
    if (result.errors.length > 0) {
      setError(result.errors.join(" "));
    }
    if (result.uploaded > 0) {
      setSent(true);
    }
    if (cameraRef.current) {
      cameraRef.current.value = "";
    }
    if (albumRef.current) {
      albumRef.current.value = "";
    }
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-1 flex-col px-4 py-8">
      <h1 className="text-2xl font-medium">傳到電腦</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        可以直接拍照，或從相簿一次選擇多張題目照片。
      </p>
      {error ? (
        <p className="mt-4 text-[var(--bad)]" role="alert">
          {error}
        </p>
      ) : null}
      {sent ? (
        <p className="mt-4 text-[var(--ok)]">{PHONE_SENT_MESSAGE}</p>
      ) : null}
      {ready ? (
        <div className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm">
            拍照
            <input
              ref={cameraRef}
              data-testid="phone-camera-input"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={onFileChange}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            從相簿選擇
            <input
              ref={albumRef}
              data-testid="phone-album-input"
              type="file"
              accept="image/*"
              multiple
              onChange={onFileChange}
            />
          </label>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
            onClick={() => {
              const albumFiles = Array.from(albumRef.current?.files ?? []);
              const cameraFiles = Array.from(cameraRef.current?.files ?? []);
              void sendSelected(albumFiles.length > 0 ? albumFiles : cameraFiles);
            }}
          >
            傳到電腦
          </button>
          <p className="text-sm text-[var(--ink-soft)]">
            支援圖片，最大 {PHONE_UPLOAD_MAX_BYTES / (1024 * 1024)}MB。
          </p>
        </div>
      ) : null}
    </main>
  );
}
