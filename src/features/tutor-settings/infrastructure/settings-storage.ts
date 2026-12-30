import {
  DEFAULT_TUTOR_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseTutorSettings,
} from "../domain/settings";
import type { TutorSettings } from "@/features/shared/domain";

let cachedRaw: string | null | undefined;
let cachedSettings: TutorSettings = { ...DEFAULT_TUTOR_SETTINGS };
const settingsListeners = new Set<() => void>();

export function loadTutorSettings(): TutorSettings {
  if (typeof window === "undefined") {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null || raw.length === 0) {
      return { ...DEFAULT_TUTOR_SETTINGS };
    }
    return parseTutorSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
}

export function getTutorSettingsSnapshot(): TutorSettings {
  if (typeof window === "undefined") {
    return cachedSettings;
  }
  const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  if (raw === cachedRaw) {
    return cachedSettings;
  }
  cachedRaw = raw;
  cachedSettings = loadTutorSettings();
  return cachedSettings;
}

export function getTutorSettingsServerSnapshot(): TutorSettings {
  return DEFAULT_TUTOR_SETTINGS;
}

export function subscribeTutorSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export function saveTutorSettings(settings: TutorSettings): void {
  const next = parseTutorSettings(settings);
  cachedSettings = next;
  if (typeof window === "undefined") {
    return;
  }
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  for (const listener of settingsListeners) {
    listener();
  }
}
