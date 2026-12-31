export const ALLOWED_STEPS_PREFIXES = ["e2e/steps/", "e2e/support/"];

const SCENARIO_LINE =
  /^\s*(?:Scenario Outline|Scenario Template|Scenario|場景大綱|場景範本|場景):\s*(.+?)\s*$/;

const FEATURE_FILE_IN_SPEC = /(?:^|\/)([^/]+\.feature)(?:\.spec\.[cm]?[jt]sx?)?$/;

const CRASH_ERROR =
  /SyntaxError|Transform failed|Cannot find module|Missing step definitions|Missing step:|browserType\.launch|config\.webServer|Timed out waiting \d+ms from config\.webServer|Process from config\.webServer was not able to start|No tests found/i;

export function parseDiffNameOnly(diffOutput) {
  return diffOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function normalizeRepoPath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

export function isAllowedStepsPath(filePath) {
  const normalized = normalizeRepoPath(filePath);
  return ALLOWED_STEPS_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function checkStepsDiff(changedPaths) {
  const normalized = changedPaths.map(normalizeRepoPath).filter((filePath) => filePath.length > 0);
  const forbiddenPaths = normalized.filter((filePath) => !isAllowedStepsPath(filePath));
  return {
    ok: normalized.length > 0 && forbiddenPaths.length === 0,
    empty: normalized.length === 0,
    forbiddenPaths,
    allowedPaths: normalized.filter((filePath) => isAllowedStepsPath(filePath)),
  };
}

export function featureFilesChangedInCommit(changedPaths) {
  return changedPaths
    .map(normalizeRepoPath)
    .filter(
      (filePath) =>
        filePath.startsWith("features/") && filePath.endsWith(".feature"),
    );
}

export function parseScenarioTitles(featureSource) {
  const titles = [];
  for (const line of featureSource.split(/\r?\n/)) {
    const match = line.match(SCENARIO_LINE);
    if (match) {
      titles.push(match[1]);
    }
  }
  return titles;
}

export function featureFileFromSpecPath(specFile) {
  const normalized = normalizeRepoPath(specFile);
  const match = normalized.match(FEATURE_FILE_IN_SPEC);
  return match ? match[1] : null;
}

export function specBelongsToFeatureFiles(spec, featureFiles) {
  const featureNames = new Set(
    featureFiles.map((filePath) => normalizeRepoPath(filePath).split("/").pop()),
  );
  const fromPath = featureFileFromSpecPath(spec.file ?? "");
  if (fromPath && featureNames.has(fromPath)) {
    return true;
  }
  return false;
}

export function specMatchesScenarioTitle(specTitle, scenarioTitles) {
  return scenarioTitles.some(
    (title) => specTitle === title || specTitle.startsWith(`${title} `) || specTitle.startsWith(`${title}(`),
  );
}

function collectSpecs(suites, specs = []) {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) {
      specs.push(spec);
    }
    collectSpecs(suite.suites, specs);
  }
  return specs;
}

function specErrorText(spec) {
  const chunks = [];
  for (const test of spec.tests ?? []) {
    for (const result of test.results ?? []) {
      if (result.error?.message) {
        chunks.push(result.error.message);
      }
      for (const error of result.errors ?? []) {
        if (error.message) {
          chunks.push(error.message);
        }
      }
    }
  }
  return chunks.join("\n");
}

function specResults(spec) {
  return (spec.tests ?? []).flatMap((test) => test.results ?? []);
}

function specTimedOut(spec) {
  return specResults(spec).some((result) => result.status === "timedOut");
}

function specFailed(spec) {
  if (specTimedOut(spec)) {
    return false;
  }
  if (spec.ok === false) {
    return true;
  }
  return (spec.tests ?? []).some((test) => test.status === "unexpected");
}

export function parsePlaywrightJsonReport(reportText) {
  try {
    const report = JSON.parse(reportText);
    if (!report || typeof report !== "object" || Array.isArray(report)) {
      return { ok: false, report: null };
    }
    return { ok: true, report };
  } catch {
    return { ok: false, report: null };
  }
}

export function classifyBddgenFailure(bddgenOutput) {
  if (/Missing step definitions/i.test(bddgenOutput)) {
    return {
      kind: "missing-steps",
      ok: false,
      reason:
        "bddgen failed because step definitions are missing. Write the steps so scenarios run and fail.",
    };
  }
  return {
    kind: "crash",
    ok: false,
    reason:
      "bddgen failed to compile or load the steps commit. A crash is not a red scenario failure.",
  };
}

export function classifyPlaywrightReport({
  playwrightStatus,
  reportText,
  specFeatureFiles,
  scenarioTitles,
}) {
  const parsed = parsePlaywrightJsonReport(reportText);
  if (!parsed.ok) {
    return {
      kind: "crash",
      ok: false,
      reason: "Playwright did not write a JSON report. The BDD run crashed before scenarios finished.",
    };
  }

  const report = parsed.report;
  const topLevelErrors = (report.errors ?? [])
    .map((error) => error.message ?? "")
    .filter((message) => message.length > 0);
  if (topLevelErrors.length > 0) {
    return {
      kind: "crash",
      ok: false,
      reason: `Playwright reported a suite-level error: ${topLevelErrors[0]}`,
    };
  }

  const specs = collectSpecs(report.suites);
  if (specs.length === 0) {
    return {
      kind: "crash",
      ok: false,
      reason: "Playwright JSON listed no scenarios. The BDD run did not execute.",
    };
  }

  const timedOutSpecs = specs.filter(specTimedOut);
  const failedSpecs = specs.filter(specFailed);
  const crashedSpecs = [...failedSpecs, ...timedOutSpecs].filter((spec) =>
    CRASH_ERROR.test(specErrorText(spec)),
  );
  if (crashedSpecs.length > 0) {
    return {
      kind: "crash",
      ok: false,
      reason: `A scenario failed from a crash, not an assertion: ${crashedSpecs[0].title}`,
    };
  }

  if (failedSpecs.length === 0 && timedOutSpecs.length === 0) {
    if (playwrightStatus === 0) {
      return {
        kind: "green",
        ok: false,
        reason: "BDD passed on the steps commit. New scenarios must fail before implementation.",
      };
    }
    return {
      kind: "crash",
      ok: false,
      reason: "Playwright exited non-zero without a failed scenario. The BDD run crashed.",
    };
  }

  if (playwrightStatus === 0) {
    return {
      kind: "green",
      ok: false,
      reason: "BDD passed on the steps commit. New scenarios must fail before implementation.",
    };
  }

  const belongsToSpecCommit = (spec) =>
    specBelongsToFeatureFiles(spec, specFeatureFiles) ||
    specMatchesScenarioTitle(spec.title ?? "", scenarioTitles);

  const failedSpecScenarios = failedSpecs.filter(belongsToSpecCommit);
  const timedOutSpecScenarios = timedOutSpecs.filter(belongsToSpecCommit);

  if (failedSpecScenarios.length === 0 && timedOutSpecScenarios.length > 0) {
    return {
      kind: "timeout",
      ok: false,
      reason:
        "BDD timed out on the spec commit scenarios. A timeout is not a red assertion failure.",
    };
  }

  if (failedSpecScenarios.length === 0) {
    return {
      kind: "wrong-scenarios",
      ok: false,
      reason:
        "BDD failed, but none of the failures came from scenarios in the .feature files changed in the spec commit.",
    };
  }

  return {
    kind: "red",
    ok: true,
    reason: `BDD is red on ${failedSpecScenarios.length} scenario(s) from the spec commit.`,
    failedTitles: failedSpecScenarios.map((spec) => spec.title),
  };
}
