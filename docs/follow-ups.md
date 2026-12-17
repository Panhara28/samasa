# Follow-ups

Manual steps and open decisions for the Claude Code standard (copied from agent-console).

## Before the first PR

- [x] **Add the `CLAUDE_CODE_OAUTH_TOKEN` repository secret** (Settings → Secrets and variables → Actions). Create it with `claude setup-token`. The Claude review jobs (`claude-code-review.yml`, the Claude jobs in `security.yml`) and `@claude` mentions (`claude.yml`) fail without it.
- [x] **Protect `main`** (same settings as agent-console): require a pull request (0 approvals), require branches to be up to date, apply the rules to admins, block force pushes and deletion, and require these checks:
  - `Lint, typecheck, test, build`
  - `Web e2e (Playwright)`
  - `Secrets, SAST, dependencies, containers`
  - `Claude security review`

  `Claude code review` runs on every PR but isn't required, as in agent-console.

- [ ] **Turn on Fork guard, then make it required.** The repo is public, and GitHub blocks `pull_request_target` there unless a policy allows it: Settings → Actions → Policies, add an active policy for `.github/workflows/fork-guard.yml` that allows only `pull_request_target`. Once `Fork guard` passes on a PR, add it to the required checks on `main`. Don't require it before that: a required check that never runs blocks every PR.
- [ ] **Never approve workflow runs on fork PRs.** A fork PR brings its own copy of the workflows, so an approved run could report a fake pass. To accept outside work, read it, close the fork PR, and push the work to a branch in this repo with a new commit on top.
- [ ] **Install the Claude GitHub App** on the repository if `@claude` mentions should work (`claude.yml`).

## Later

- [ ] **Enable "Require review from Code Owners" on `main` when a second reviewer joins.** Not before: GitHub doesn't let you approve your own PRs, so every PR touching `.claude/`, `CLAUDE.md`, `AGENTS.md` or `.github/` would be blocked.
- [x] **Format the codebase once.** Done: the whole codebase follows `.prettierrc.json` (except `src/components/ui`, kept as shadcn generates it), CI runs `npm run format:check`, and `.git-blame-ignore-revs` hides the formatting commit from blame.
- [ ] **Review gate: root files.** `package.json`, `next.config.ts`, `eslint.config.mjs`, `playwright.config.ts`, `vitest.config.mts`, `CLAUDE.md` and `AGENTS.md` steer the build or the agent but aren't required reading for the Claude reviews, only a warning. Decide whether to add them to the required-folder regex in both review workflows (and to `.github/scripts/claude-review.test.sh`).
- [ ] **Pin the scanner images** in `security.yml` (gitleaks, semgrep, trivy) to versions or digests instead of `latest`.
- [ ] **More tests.** Covered so far: `domain.ts`, `rbac.ts`, `setup.ts`, `export.ts` and three smoke pages. Still to do: the api layer (`mutate()` rollback) and an e2e test for the main CI create/edit flow.
- [ ] **Practice and sample CSV files skip the formula guard** (LOW, security review of `test/setup-export`). `practiceCsv` in `src/lib/setup.ts` and `sampleFor` in `src/components/views/import-export.tsx` join user and CI type names with commas by hand, so a name like `=HYPERLINK(...)` becomes a live formula in Excel, and a name with a comma shifts the columns. Fix: build both with `Papa.unparse` and the same `safe()` guard (for example a shared `toCsv(rows)` in `src/lib/export.ts`), and add a test with a hostile user name.
- [ ] **Check the formula guard against full-width and space-led values** (INFO, needs verification). `safe()` checks only the ASCII first character. Test whether the spreadsheet apps you use evaluate `＝SUM(1)` (full-width) or ` =SUM(1)` (leading space). If one does, widen the guard.
- [ ] Known limits of the Claude review gate carried over from agent-console: see agent-console's `docs/follow-ups.md`, section on the review gate (workflow files from an old base, config files after a base change, token scrubbing).
