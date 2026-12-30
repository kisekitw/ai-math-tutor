import { describe, expect, test } from "vitest";
import {
  DEFAULT_TUTOR_SETTINGS,
  getPersonaOpeningGreeting,
  gradeLabel,
  parseTutorSettings,
  parseTutorSettingsStrict,
  personaLabel,
} from "./settings";


describe("parseTutorSettings", () => {
  test("falls back to defaults on corrupt data", () => {
    expect(parseTutorSettings(null)).toEqual(DEFAULT_TUTOR_SETTINGS);
    expect(parseTutorSettings({ grade: "G9" })).toEqual(DEFAULT_TUTOR_SETTINGS);
    expect(parseTutorSettings("nope")).toEqual(DEFAULT_TUTOR_SETTINGS);
    expect(
      parseTutorSettings({
        grade: "G6",
        guidanceMode: "standard",
        persona: "warmSenior",
        modelId: 3,
      }),
    ).toEqual(DEFAULT_TUTOR_SETTINGS);
  });

  test("drops a blank model id", () => {
    expect(
      parseTutorSettings({
        grade: "G6",
        guidanceMode: "standard",
        persona: "warmSenior",
        modelId: "   ",
      }),
    ).toEqual({
      grade: "G6",
      guidanceMode: "standard",
      persona: "warmSenior",
    });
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
    expect(parseTutorSettingsStrict({ grade: "G6" })).toEqual({
      ok: false,
      error: "AI 設定格式不正確。",
    });
    expect(parseTutorSettingsStrict("nope").ok).toBe(false);
    expect(
      parseTutorSettingsStrict({
        grade: "G6",
        guidanceMode: "standard",
        persona: "warmSenior",
        modelId: 3,
      }).ok,
    ).toBe(false);
  });

  test("trims a provided model id", () => {
    expect(
      parseTutorSettingsStrict({
        grade: "J1",
        guidanceMode: "challenge",
        persona: "studyBuddy",
        modelId: " mock-openai ",
      }),
    ).toEqual({
      ok: true,
      value: {
        grade: "J1",
        guidanceMode: "challenge",
        persona: "studyBuddy",
        modelId: "mock-openai",
      },
    });
  });
});


test("persona opening greetings mention the topic and stay answer-free", () => {
  for (const persona of [
    "warmSenior",
    "studyBuddy",
    "funnyClassmate",
    "cramSchoolPro",
  ] as const) {
    const greeting = getPersonaOpeningGreeting(persona, "  ");
    expect(greeting).toContain("這題");
    expect(greeting).not.toContain("x = 4");
    expect(greeting).not.toContain("？");
    expect(personaLabel(persona).length).toBeGreaterThan(0);
  }
  expect(getPersonaOpeningGreeting("funnyClassmate", "一元一次方程式")).toContain(
    "開心果同學",
  );
  expect(gradeLabel("H2")).toBe("高中二年級");
});
