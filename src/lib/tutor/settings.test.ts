import { afterEach, describe, expect, test } from "vitest";
import {
  DEFAULT_TUTOR_SETTINGS,
  SETTINGS_STORAGE_KEY,
  getPersonaOpeningGreeting,
  loadTutorSettings,
  parseTutorSettings,
  parseTutorSettingsStrict,
  saveTutorSettings,
} from "./settings";

afterEach(() => {
  localStorage.clear();
});

describe("parseTutorSettings", () => {
  test("falls back to defaults on corrupt data", () => {
    expect(parseTutorSettings(null)).toEqual(DEFAULT_TUTOR_SETTINGS);
    expect(parseTutorSettings({ grade: "G9" })).toEqual(DEFAULT_TUTOR_SETTINGS);
    expect(parseTutorSettings("nope")).toEqual(DEFAULT_TUTOR_SETTINGS);
  });

  test("keeps a valid settings object", () => {
    expect(
      parseTutorSettings({
        grade: "J1",
        guidanceMode: "challenge",
        persona: "funnyClassmate",
        modelId: " mock-openai ",
      }),
    ).toEqual({
      grade: "J1",
      guidanceMode: "challenge",
      persona: "funnyClassmate",
      modelId: "mock-openai",
    });
  });
});

describe("parseTutorSettingsStrict", () => {
  test("defaults when settings are omitted", () => {
    expect(parseTutorSettingsStrict(undefined)).toEqual({
      ok: true,
      value: DEFAULT_TUTOR_SETTINGS,
    });
  });

  test("rejects invalid settings", () => {
    expect(parseTutorSettingsStrict({ grade: "G6" }).ok).toBe(false);
  });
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

test("persona opening greetings mention the topic and stay answer-free", () => {
  const greeting = getPersonaOpeningGreeting("funnyClassmate", "一元一次方程式");
  expect(greeting).toContain("開心果同學");
  expect(greeting).toContain("一元一次方程式");
  expect(greeting).not.toContain("x = 4");
  expect(greeting).not.toContain("？");
});
