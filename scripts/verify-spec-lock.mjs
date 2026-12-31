#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { checkSpecLock, parseDiffNameOnly } from "./spec-lock.mjs";

const specCommitSha = process.argv[2];

if (!specCommitSha) {
  console.error("Usage: npm run verify:spec-lock -- <spec-commit-sha>");
  process.exit(1);
}

const resolved = spawnSync(
  "git",
  ["rev-parse", "--verify", `${specCommitSha}^{commit}`],
  { encoding: "utf8" },
);

if (resolved.status !== 0) {
  console.error(
    `Spec-lock failed: ${specCommitSha} is not a valid commit.\n${resolved.stderr.trim()}`,
  );
  process.exit(1);
}

const specCommit = resolved.stdout.trim();
const diff = spawnSync(
  "git",
  ["diff", "--name-only", `${specCommit}..HEAD`, "--", "features/"],
  { encoding: "utf8" },
);

if (diff.status !== 0) {
  console.error(
    `Spec-lock failed: git diff --name-only ${specCommit}..HEAD -- features/ did not run.\n${diff.stderr.trim()}`,
  );
  process.exit(1);
}

const result = checkSpecLock(parseDiffNameOnly(diff.stdout));

if (!result.ok) {
  console.error(
    [
      `Spec-lock failed: .feature files changed after ${specCommit}.`,
      "Implementation must not edit features/**/*.feature after the spec commit.",
      ...result.changedFeatureFiles.map((filePath) => `- ${filePath}`),
    ].join("\n"),
  );
  process.exit(1);
}

console.log(
  `Spec-lock OK: features/ is untouched since ${specCommit}.`,
);
