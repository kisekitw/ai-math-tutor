#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkStepsDiff,
  classifyBddgenFailure,
  classifyPlaywrightReport,
  featureFilesChangedInCommit,
  parseDiffNameOnly,
  parseScenarioTitles,
} from "./red-steps.mjs";

const specCommitArg = process.argv[2];
const stepsCommitArg = process.argv[3];

if (!specCommitArg || !stepsCommitArg) {
  console.error("Usage: npm run verify:red-steps -- <spec-commit-sha> <steps-commit-sha>");
  process.exit(1);
}

function git(args, options = {}) {
  return spawnSync("git", args, { encoding: "utf8", ...options });
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function resolveCommit(sha, label) {
  const resolved = git(["rev-parse", "--verify", `${sha}^{commit}`]);
  if (resolved.status !== 0) {
    fail(
      `Red-steps failed: ${label} ${sha} is not a valid commit.\n${resolved.stderr.trim()}`,
    );
    return null;
  }
  return resolved.stdout.trim();
}

const repoRootResult = git(["rev-parse", "--show-toplevel"]);
if (repoRootResult.status !== 0) {
  console.error("Red-steps failed: not inside a git repository.");
  process.exit(1);
}
const repoRoot = repoRootResult.stdout.trim();

const specCommit = resolveCommit(specCommitArg, "SPEC_SHA");
const stepsCommit = resolveCommit(stepsCommitArg, "STEPS_SHA");
if (!specCommit || !stepsCommit) {
  process.exit(1);
}

const ancestor = git(["merge-base", "--is-ancestor", specCommit, stepsCommit]);
if (ancestor.status !== 0) {
  console.error(
    `Red-steps failed: ${stepsCommit} is not a descendant of ${specCommit}.`,
  );
  process.exit(1);
}

const stepsDiff = git(["diff", "--name-only", `${specCommit}..${stepsCommit}`]);
if (stepsDiff.status !== 0) {
  console.error(
    `Red-steps failed: git diff --name-only ${specCommit}..${stepsCommit} did not run.\n${stepsDiff.stderr.trim()}`,
  );
  process.exit(1);
}

const diffCheck = checkStepsDiff(parseDiffNameOnly(stepsDiff.stdout));
if (!diffCheck.ok) {
  const lines = ["Red-steps failed: the steps commit may change only e2e/steps/** and e2e/support/**."];
  if (diffCheck.empty) {
    lines.push("The steps commit has no file changes after the spec commit.");
  }
  for (const filePath of diffCheck.forbiddenPaths) {
    lines.push(`- ${filePath}`);
  }
  console.error(lines.join("\n"));
  process.exit(1);
}

const specFilesDiff = git([
  "diff-tree",
  "--no-commit-id",
  "--name-only",
  "-r",
  specCommit,
  "--",
  "features/",
]);
if (specFilesDiff.status !== 0) {
  console.error(
    `Red-steps failed: could not list feature files changed in ${specCommit}.\n${specFilesDiff.stderr.trim()}`,
  );
  process.exit(1);
}

const specFeatureFiles = featureFilesChangedInCommit(
  parseDiffNameOnly(specFilesDiff.stdout),
);
if (specFeatureFiles.length === 0) {
  console.error(
    `Red-steps failed: ${specCommit} did not change any features/*.feature file.`,
  );
  process.exit(1);
}

const scenarioTitles = [];
for (const featureFile of specFeatureFiles) {
  const shown = git(["show", `${specCommit}:${featureFile}`]);
  if (shown.status !== 0) {
    console.error(
      `Red-steps failed: could not read ${featureFile} at ${specCommit}.\n${shown.stderr.trim()}`,
    );
    process.exit(1);
  }
  scenarioTitles.push(...parseScenarioTitles(shown.stdout));
}

const nodeModules = join(repoRoot, "node_modules");
if (!existsSync(nodeModules)) {
  console.error("Red-steps failed: node_modules is missing. Run npm install first.");
  process.exit(1);
}

const scratchDir = mkdtempSync(join(tmpdir(), "red-steps-"));
const worktreeDir = join(scratchDir, "tree");
const jsonReportPath = join(scratchDir, "bdd-report.json");
let worktreeAdded = false;

function cleanup() {
  if (worktreeAdded) {
    git(["worktree", "remove", "--force", worktreeDir], { cwd: repoRoot });
  }
  rmSync(scratchDir, { recursive: true, force: true });
}

try {
  const added = git(["worktree", "add", "--detach", worktreeDir, stepsCommit], {
    cwd: repoRoot,
  });
  if (added.status !== 0) {
    fail(
      `Red-steps failed: could not create a worktree at ${stepsCommit}.\n${added.stderr.trim()}`,
    );
  } else {
    worktreeAdded = true;
    const copiedModules = spawnSync(
      "cp",
      ["-a", nodeModules, join(worktreeDir, "node_modules")],
      { encoding: "utf8" },
    );
    if (copiedModules.status !== 0) {
      fail(
        `Red-steps failed: could not copy node_modules into the steps worktree.\n${copiedModules.stderr.trim()}`,
      );
    } else {
      const bddgenBin = join(worktreeDir, "node_modules", ".bin", "bddgen");
      const playwrightBin = join(worktreeDir, "node_modules", ".bin", "playwright");
      const bddgen = spawnSync(bddgenBin, ["-c", "playwright.bdd.config.ts"], {
        cwd: worktreeDir,
        encoding: "utf8",
        env: process.env,
      });
      const bddgenOutput = `${bddgen.stdout ?? ""}\n${bddgen.stderr ?? ""}`;
      if (bddgen.status !== 0) {
        const classified = classifyBddgenFailure(bddgenOutput);
        fail(`Red-steps failed: ${classified.reason}\n${bddgenOutput.trim()}`);
      } else {
        const playwright = spawnSync(
          playwrightBin,
          [
            "test",
            "-c",
            "playwright.bdd.config.ts",
            "--retries=0",
            "--reporter=json",
          ],
          {
            cwd: worktreeDir,
            encoding: "utf8",
            env: {
              ...process.env,
              PLAYWRIGHT_JSON_OUTPUT_FILE: jsonReportPath,
            },
          },
        );

        let reportText = "";
        if (existsSync(jsonReportPath)) {
          reportText = readFileSync(jsonReportPath, "utf8");
        } else if (playwright.stdout?.trim().startsWith("{")) {
          reportText = playwright.stdout;
        }

        const classified = classifyPlaywrightReport({
          playwrightStatus: playwright.status ?? 1,
          reportText,
          specFeatureFiles,
          scenarioTitles,
        });

        if (!classified.ok) {
          const extra = [playwright.stderr, playwright.stdout]
            .filter(Boolean)
            .join("\n")
            .trim();
          fail(
            [`Red-steps failed: ${classified.reason}`, extra]
              .filter((line) => line.length > 0)
              .join("\n"),
          );
        } else {
          console.log(
            [
              `Red-steps OK: ${stepsCommit} is red for scenarios from ${specCommit}.`,
              classified.reason,
              ...classified.failedTitles.map((title) => `- ${title}`),
            ].join("\n"),
          );
        }
      }
    }
  }
} finally {
  cleanup();
}

if (process.exitCode) {
  process.exit(process.exitCode);
}
