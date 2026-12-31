<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# AI 數學家教

This file is the repo's single source of truth for agents.

## Project overview

AI 數學家教 is a Traditional Chinese (zh-TW) web app for guided math tutoring. It is modeled on PenPower's "AI 數學家教王". Students bring a problem, work through it, and get Socratic hints. The tutor does not dump the final answer.

Slice 1 is in place: photo or file import, a handwriting canvas, and Socratic Gemini guidance. Later slices are still unbuilt.

## Roadmap

Build these as separate feature slices, each verified on the running app:

1. Photo problem import
2. Touch and stylus handwriting canvas, plus work-photo analysis
3. Socratic step-by-step guidance that does not give away answers
4. Switchable AI models and tutor personas
5. Mistake notebook with weak-topic analysis
6. Parent daily and weekly reports

Do not stub these features on the landing page.

## Architecture and code rules

- Use Next.js App Router and strict TypeScript.
- Keep diffs small. Do not add layers, wrappers, or unused boilerplate.
- Put product code under `src/features/`. Name folders after the student-facing capability: `problem-import`, `tutor-settings`, `learning-center`, `solving-workspace`, plus `shared`.
- Inside a feature, create only the layers that feature needs: `domain/`, `application/`, `infrastructure/`, `ui/`, and a public `index.ts`. Do not add an empty layer.
- Keep `src/features/**/domain/**` free of React, Next.js, `fetch`, DOM, `localStorage`, and `process.env`.
- Keep server-only provider factories in `src/features/solving-workspace/server.ts`. Client code must not import that file.
- Cross-feature imports go through `@/features/<feature>` or `@/features/shared/domain`. Do not deep-import another feature's `domain`, `application`, `infrastructure`, or `ui` folders.
- `npm run lint` enforces those boundaries. A forbidden import fails lint.
- Validate data at system boundaries such as request payloads, environment variables, and model responses.
- Keep domain logic in pure functions. UI and route handlers stay thin.
- Store secrets in `.env.local`. Copy `.env.example` and fill in local values. Never commit `.env.local` or real keys.
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code.

## pstack workflow

- Use `poteto-mode` for pull requests.
- Run `architect` before new features.
- Use `principle-fix-root-causes` for bugs.
- Use `principle-prove-it-works` on the real running app.
- After interactive feature slices land, add and keep a project verification skill with `create-verification-skill` and `maintain-verification-skill`.

## Commands

Install dependencies with `npm install`.

| Task | Command |
| --- | --- |
| Dev server | `npm run dev` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Production build | `npm run build` |
| Unit tests | `npm test` |
| Mutation tests | `npm run test:mutation` |
| Playwright e2e | `npm run test:e2e` |
| Playwright BDD | `npm run test:bdd` |
| Spec-lock check | `npm run verify:spec-lock -- <spec-commit-sha>` |
| Red-steps check | `npm run verify:red-steps -- <spec-commit-sha> <steps-commit-sha>` |

`npm run test:mutation` runs StrykerJS against `src/features/**/domain/**/*.ts`. The mutation score must stay at or above `80`, the `thresholds.break` value in `stryker.config.mjs`.

Playwright builds and starts the Next.js app through `webServer` in `playwright.config.ts`. `npm run test:bdd` uses the same `TUTOR_TEST_MODE=1` webServer in `playwright.bdd.config.ts`. Install the Chromium browser once with `npx playwright install chromium`.

## BDD, Example Mapping, and Spec-Lock

Write the behavioral spec before the implementation.

1. Run Example Mapping for the slice. Capture Rules, Concrete Examples, and Open Questions. Do not start coding while an Open Question still changes the examples.
2. Commit `features/<slice>.feature` first. That commit is the immutable spec commit. Record its SHA as `SPEC_SHA`.
3. Commit step definitions next. That commit is the STEPS commit. Record its SHA as `STEPS_SHA`. The diff `SPEC_SHA..STEPS_SHA` may change only `e2e/steps/**` and `e2e/support/**`. A rename counts as a change to both the old path and the new path. On `STEPS_SHA`, `npm run test:bdd` must fail because the new scenarios are unimplemented. Missing step definitions, a compile error, a config crash, a webServer failure, or a timeout-only run do not count as red.
4. After the spec commit, implementation agents must never edit `features/**/*.feature`. Change steps, app code, or tests instead. If the examples themselves are wrong, stop and make a new spec commit on purpose.
5. Implement the slice until `npm run test:bdd` is green. Then land any remaining fix commits.
6. Run `npm run test:bdd` with unit tests (`npm test`), mutation tests (`npm run test:mutation`), and Playwright e2e (`npm run test:e2e`).
7. Independent reviewers run both `npm run verify:spec-lock -- <SPEC_SHA>` and `npm run verify:red-steps -- <SPEC_SHA> <STEPS_SHA>`. Spec-lock diffs `features/` from `SPEC_SHA` to `HEAD` and fails if any `.feature` file changed. Red-steps checks out `STEPS_SHA` in a temporary worktree, asserts that the `SPEC_SHA..STEPS_SHA` diff only changes `e2e/steps/**` and `e2e/support/**`, runs the BDD suite, and exits 0 only when at least one scenario from the `.feature` files changed in `SPEC_SHA` fails as an assertion. Other new scenarios may pass or time out. A timeout-only run is not red.

## Anti-rules

- Never merge to `main` without explicit approval.
- Never weaken or skip failing tests.
- Never commit secrets.
