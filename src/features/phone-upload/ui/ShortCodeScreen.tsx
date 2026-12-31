"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function ShortCodeScreen() {
  const router = useRouter();
  const [shortCode, setShortCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const response = await fetch("/api/phone-upload/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortCode }),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "string"
          ? payload.error
          : "找不到這個短碼，請再確認一次。";
      setError(message);
      return;
    }
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("uploadPath" in payload) ||
      typeof payload.uploadPath !== "string"
    ) {
      setError("找不到這個短碼，請再確認一次。");
      return;
    }
    router.push(payload.uploadPath);
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-1 flex-col px-4 py-8">
      <h1 className="text-2xl font-medium">輸入手機短碼</h1>
      <form className="mt-6 flex flex-col gap-4" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex flex-col gap-2">
          輸入短碼
          <input
            aria-label="輸入短碼"
            className="min-h-11 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3"
            value={shortCode}
            onChange={(event) => setShortCode(event.target.value)}
            autoCapitalize="characters"
            autoCorrect="off"
          />
        </label>
        {error ? (
          <p className="text-[var(--bad)]" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--accent)] px-4 text-white"
        >
          開啟上傳頁
        </button>
      </form>
    </main>
  );
}
