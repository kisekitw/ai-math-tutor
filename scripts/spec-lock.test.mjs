import { describe, expect, test } from "vitest";
import {
  changedFeatureFiles,
  checkSpecLock,
  parseDiffNameOnly,
} from "./spec-lock.mjs";

describe("parseDiffNameOnly", () => {
  test("returns an empty list for blank git output", () => {
    expect(parseDiffNameOnly("")).toEqual([]);
    expect(parseDiffNameOnly("\n\n")).toEqual([]);
  });

  test("splits git diff --name-only lines and drops blanks", () => {
    expect(
      parseDiffNameOnly("features/socratic-tutor.feature\n\nsrc/app/page.tsx\n"),
    ).toEqual(["features/socratic-tutor.feature", "src/app/page.tsx"]);
  });
});

describe("changedFeatureFiles", () => {
  test("keeps only .feature files under features/", () => {
    expect(
      changedFeatureFiles([
        "features/socratic-tutor.feature",
        "features/notes.md",
        "e2e/steps/tutor.steps.ts",
        "features/nested/later.feature",
      ]),
    ).toEqual([
      "features/socratic-tutor.feature",
      "features/nested/later.feature",
    ]);
  });

  test("normalizes Windows separators before matching", () => {
    expect(changedFeatureFiles(["features\\socratic-tutor.feature"])).toEqual([
      "features/socratic-tutor.feature",
    ]);
  });
});

describe("checkSpecLock", () => {
  test("passes when features/ has no .feature changes", () => {
    expect(checkSpecLock([])).toEqual({
      ok: true,
      changedFeatureFiles: [],
    });
    expect(checkSpecLock(["e2e/steps/tutor.steps.ts"])).toEqual({
      ok: true,
      changedFeatureFiles: [],
    });
  });

  test("fails and lists every modified .feature file", () => {
    expect(
      checkSpecLock([
        "features/socratic-tutor.feature",
        "features/later-slice.feature",
        "AGENTS.md",
      ]),
    ).toEqual({
      ok: false,
      changedFeatureFiles: [
        "features/socratic-tutor.feature",
        "features/later-slice.feature",
      ],
    });
  });
});
