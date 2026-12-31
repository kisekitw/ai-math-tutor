import { describe, expect, test } from "vitest";
import {
  checkStepsDiff,
  classifyBddgenFailure,
  classifyPlaywrightReport,
  featureFileFromSpecPath,
  featureFilesChangedInCommit,
  isAllowedStepsPath,
  parseDiffNameOnly,
  parsePlaywrightJsonReport,
  parseScenarioTitles,
  specBelongsToFeatureFiles,
  specMatchesScenarioTitle,
} from "./red-steps.mjs";

function failedSpec({
  title,
  file,
  message = 'Error: expect(locator).toBeVisible()\n\nTimed out 5000ms waiting for expect(locator).toBeVisible()',
}) {
  return {
    title,
    file,
    ok: false,
    tests: [
      {
        status: "unexpected",
        results: [{ status: "failed", error: { message }, errors: [{ message }] }],
      },
    ],
  };
}

function passedSpec({ title, file }) {
  return {
    title,
    file,
    ok: true,
    tests: [{ status: "expected", results: [{ status: "passed" }] }],
  };
}

function timedOutSpec({
  title,
  file,
  message = "Test timeout of 30000ms exceeded.",
}) {
  return {
    title,
    file,
    ok: false,
    tests: [
      {
        status: "unexpected",
        results: [{ status: "timedOut", error: { message }, errors: [{ message }] }],
      },
    ],
  };
}

function reportWith(specs, extras = {}) {
  return JSON.stringify({
    errors: extras.errors ?? [],
    stats: extras.stats ?? {
      expected: specs.filter((spec) => spec.ok).length,
      unexpected: specs.filter((spec) => !spec.ok).length,
      skipped: 0,
      flaky: 0,
    },
    suites: [
      {
        title: "chromium",
        specs: [],
        suites: [
          {
            title: "probe.feature.spec.js",
            file: specs[0]?.file ?? "probe.feature.spec.js",
            specs,
          },
        ],
      },
    ],
  });
}

describe("parseDiffNameOnly", () => {
  test("returns an empty list for blank git output", () => {
    expect(parseDiffNameOnly("")).toEqual([]);
    expect(parseDiffNameOnly("\n\n")).toEqual([]);
  });

  test("splits git diff --name-only lines and drops blanks", () => {
    expect(parseDiffNameOnly("e2e/steps/probe.steps.ts\n\nsrc/app/page.tsx\n")).toEqual([
      "e2e/steps/probe.steps.ts",
      "src/app/page.tsx",
    ]);
  });
});

describe("checkStepsDiff", () => {
  test("allows only step-definition and BDD support paths", () => {
    expect(isAllowedStepsPath("e2e/steps/tutor.steps.ts")).toBe(true);
    expect(isAllowedStepsPath("e2e/support/hooks.ts")).toBe(true);
    expect(isAllowedStepsPath("e2e\\steps\\tutor.steps.ts")).toBe(true);
    expect(isAllowedStepsPath("e2e/helpers.ts")).toBe(false);
    expect(isAllowedStepsPath("src/app/page.tsx")).toBe(false);
    expect(isAllowedStepsPath("features/socratic-tutor.feature")).toBe(false);
  });

  test("passes when the steps commit only touches allowed paths", () => {
    expect(
      checkStepsDiff(["e2e/steps/probe.steps.ts", "e2e/support/world.ts"]),
    ).toEqual({
      ok: true,
      empty: false,
      forbiddenPaths: [],
      allowedPaths: ["e2e/steps/probe.steps.ts", "e2e/support/world.ts"],
    });
  });

  test("fails when the steps commit also touches src or features", () => {
    expect(
      checkStepsDiff([
        "e2e/steps/probe.steps.ts",
        "src/app/page.tsx",
        "features/probe.feature",
      ]),
    ).toEqual({
      ok: false,
      empty: false,
      forbiddenPaths: ["src/app/page.tsx", "features/probe.feature"],
      allowedPaths: ["e2e/steps/probe.steps.ts"],
    });
  });

  test("fails when the steps commit changes nothing", () => {
    expect(checkStepsDiff([])).toEqual({
      ok: false,
      empty: true,
      forbiddenPaths: [],
      allowedPaths: [],
    });
  });
});

describe("spec commit scenario identity", () => {
  test("keeps only .feature files under features/", () => {
    expect(
      featureFilesChangedInCommit([
        "features/probe.feature",
        "features/notes.md",
        "e2e/steps/probe.steps.ts",
      ]),
    ).toEqual(["features/probe.feature"]);
  });

  test("reads scenario titles from English and zh-TW feature files", () => {
    expect(
      parseScenarioTitles(`# language: zh-TW
功能: 探測
  場景: 新步驟必須先紅燈
    假如 學生看到探測
  場景大綱: 大綱案例
    假如 學生看到 <值>
  Scenario: English scenario
    Given a probe
`),
    ).toEqual(["新步驟必須先紅燈", "大綱案例", "English scenario"]);
  });

  test("maps a generated Playwright file back to its feature file", () => {
    expect(
      featureFileFromSpecPath(".features-gen/features/probe.feature.spec.js"),
    ).toBe("probe.feature");
    expect(
      specBelongsToFeatureFiles(
        { file: "/tmp/tree/.features-gen/features/probe.feature.spec.js" },
        ["features/probe.feature"],
      ),
    ).toBe(true);
    expect(
      specBelongsToFeatureFiles(
        { file: ".features-gen/features/socratic-tutor.feature.spec.js" },
        ["features/probe.feature"],
      ),
    ).toBe(false);
  });

  test("matches outline example titles to the scenario name", () => {
    expect(specMatchesScenarioTitle("大綱案例", ["大綱案例"])).toBe(true);
    expect(specMatchesScenarioTitle("大綱案例 Example #1", ["大綱案例"])).toBe(true);
    expect(specMatchesScenarioTitle("其他場景", ["大綱案例"])).toBe(false);
  });
});

describe("classifyBddgenFailure", () => {
  test("treats missing step definitions as not red", () => {
    expect(
      classifyBddgenFailure("Missing step definitions: 2\n\nUse snippets above to create missing steps."),
    ).toMatchObject({ kind: "missing-steps", ok: false });
  });

  test("treats a syntax error as a crash, not red", () => {
    expect(
      classifyBddgenFailure("SyntaxError: e2e/steps/probe.steps.ts: Missing semicolon. (3:4)"),
    ).toMatchObject({ kind: "crash", ok: false });
  });
});

describe("classifyPlaywrightReport", () => {
  const specFeatureFiles = ["features/probe.feature"];
  const scenarioTitles = ["新步驟必須先紅燈"];

  test("accepts a JSON report whose spec-commit scenario failed an assertion", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 1,
      reportText: reportWith([
        passedSpec({
          title: "蘇格拉底引導不洩漏答案",
          file: ".features-gen/features/socratic-tutor.feature.spec.js",
        }),
        failedSpec({
          title: "新步驟必須先紅燈",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
      ]),
      specFeatureFiles,
      scenarioTitles,
    });
    expect(result).toMatchObject({
      kind: "red",
      ok: true,
      failedTitles: ["新步驟必須先紅燈"],
    });
  });

  test("rejects a green BDD run", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 0,
      reportText: reportWith([
        passedSpec({
          title: "新步驟必須先紅燈",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
      ]),
      specFeatureFiles,
      scenarioTitles,
    });
    expect(result).toMatchObject({ kind: "green", ok: false });
  });

  test("rejects a suite crash with no JSON report", () => {
    expect(parsePlaywrightJsonReport("not json")).toEqual({ ok: false, report: null });
    expect(
      classifyPlaywrightReport({
        playwrightStatus: 1,
        reportText: "",
        specFeatureFiles,
        scenarioTitles,
      }),
    ).toMatchObject({ kind: "crash", ok: false });
  });

  test("rejects a webServer crash reported as a suite-level error", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 1,
      reportText: reportWith(
        [
          passedSpec({
            title: "新步驟必須先紅燈",
            file: ".features-gen/features/probe.feature.spec.js",
          }),
        ],
        {
          errors: [
            {
              message:
                "Error: Timed out waiting 180000ms from config.webServer.",
            },
          ],
        },
      ),
      specFeatureFiles,
      scenarioTitles,
    });
    expect(result).toMatchObject({ kind: "crash", ok: false });
  });

  test("rejects a timeout-only failure as not red", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 1,
      reportText: reportWith([
        timedOutSpec({
          title: "新步驟必須先紅燈",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
      ]),
      specFeatureFiles,
      scenarioTitles,
    });
    expect(result).toMatchObject({ kind: "timeout", ok: false });
  });

  test("accepts an assertion failure even when another spec scenario times out", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 1,
      reportText: reportWith([
        failedSpec({
          title: "新步驟必須先紅燈",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
        timedOutSpec({
          title: "第二個新場景",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
      ]),
      specFeatureFiles,
      scenarioTitles: ["新步驟必須先紅燈", "第二個新場景"],
    });
    expect(result).toMatchObject({
      kind: "red",
      ok: true,
      failedTitles: ["新步驟必須先紅燈"],
    });
  });

  test("rejects failures that did not come from the spec commit scenarios", () => {
    const result = classifyPlaywrightReport({
      playwrightStatus: 1,
      reportText: reportWith([
        failedSpec({
          title: "蘇格拉底引導不洩漏答案",
          file: ".features-gen/features/socratic-tutor.feature.spec.js",
        }),
        passedSpec({
          title: "新步驟必須先紅燈",
          file: ".features-gen/features/probe.feature.spec.js",
        }),
      ]),
      specFeatureFiles,
      scenarioTitles,
    });
    expect(result).toMatchObject({ kind: "wrong-scenarios", ok: false });
  });
});
