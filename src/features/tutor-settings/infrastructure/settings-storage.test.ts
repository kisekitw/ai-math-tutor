import { afterEach, describe, expect, test } from "vitest";
import { DEFAULT_TUTOR_SETTINGS, SETTINGS_STORAGE_KEY } from "../domain/settings";
import { loadTutorSettings, saveTutorSettings } from "./settings-storage";

afterEach(() => {
  localStorage.clear();
});

describe("localStorage settings", () => {
  test("round-trips saved settings", () => {
    const settings = {
      grade: "J1" as const,
      guidanceMode: "challenge" as const,
      persona: "funnyClassmate" as const,
      modelId: "mock-openai",
    };
    saveTutorSettings(settings);
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toContain("funnyClassmate");
    expect(loadTutorSettings()).toEqual(settings);
  });

  test("loads defaults when storage is corrupt", () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, "{not json");
    expect(loadTutorSettings()).toEqual(DEFAULT_TUTOR_SETTINGS);
  });
});
