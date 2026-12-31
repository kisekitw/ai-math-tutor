"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  PHONE_UPLOAD_MAX_BYTES,
  parsePhoneUploadFile,
} from "../domain/upload";
import { SESSION_EXPIRED_MESSAGE } from "../domain/session";

export function PhoneUploadScreen({ token }: { token: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
    const next = event.target.files?.[0] ?? null;
    setFile(next);
    setSent(false);
    setError(null);
  }

  async function sendPhoto() {
    const selected = inputRef.current?.files?.[0] ?? file;
    if (!selected) {
      setError("請選擇要傳到電腦的照片。");
      return;
    }
    const parsed = parsePhoneUploadFile({
      mimeType: selected.type,
      byteLength: selected.size,
    });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    const body = new FormData();
    body.set("file", selected);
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
      setError(message);
      return;
    }
    setSent(true);
    setFile(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-1 flex-col px-4 py-8">
      <h1 className="text-2xl font-medium">傳到電腦</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        可以直接拍照，或從相簿選擇題目照片。
      </p>
      {error ? (
        <p className="mt-4 text-[var(--bad)]" role="alert">
          {error}
        </p>
      ) : null}
      {sent ? (
        <p className="mt-4 text-[var(--ok)]">已傳到電腦 ✓</p>
      ) : null}
      {ready ? (
        <div className="mt-6 flex flex-col gap-4">
          <input
            ref={inputRef}
            data-testid="phone-photo-input"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onFileChange}
          />
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
            onClick={() => void sendPhoto()}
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
