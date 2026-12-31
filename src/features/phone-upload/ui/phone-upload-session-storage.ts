export const PHONE_UPLOAD_SESSION_STORAGE_KEY =
  "ai-math-tutor.phone-upload-session";

export type RememberedPhoneUploadSession = {
  token: string;
  shortCode: string;
  uploadPath: string;
};

export function readRememberedPhoneUploadSession(): RememberedPhoneUploadSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  const raw = window.localStorage.getItem(PHONE_UPLOAD_SESSION_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.token !== "string" ||
      typeof record.shortCode !== "string" ||
      typeof record.uploadPath !== "string"
    ) {
      return null;
    }
    return {
      token: record.token,
      shortCode: record.shortCode,
      uploadPath: record.uploadPath,
    };
  } catch {
    return null;
  }
}

export function writeRememberedPhoneUploadSession(
  session: RememberedPhoneUploadSession,
) {
  window.localStorage.setItem(
    PHONE_UPLOAD_SESSION_STORAGE_KEY,
    JSON.stringify(session),
  );
}

export function clearRememberedPhoneUploadSession() {
  window.localStorage.removeItem(PHONE_UPLOAD_SESSION_STORAGE_KEY);
}
