# Follow-ups

Manual steps and open decisions for the Claude Code standard (copied from agent-console).

## Before the first PR

- [ ] **Add the `CLAUDE_CODE_OAUTH_TOKEN` repository secret** (Settings → Secrets and variables → Actions). Create it with `claude setup-token`. The Claude review jobs (`claude-code-review.yml`, the Claude jobs in `security.yml`) and `@claude` mentions (`claude.yml`) fail without it.
- [ ] **Protect `main`:** require a pull request, require branches to be up to date, block force pushes, and make these checks required:
  - `Lint, typecheck, test, build`
  - `Web e2e (Playwright)`
  - `Secrets, SAST, dependencies, containers`
  - `Claude security review`
  - `Claude code review`
  - `Fork guard`
- [ ] **Install the Claude GitHub App** on the repository if `@claude` mentions should work (`claude.yml`).

## Later

- [ ] **Enable "Require review from Code Owners" on `main` when a second reviewer joins.** Not before: GitHub doesn't let you approve your own PRs, so every PR touching `.claude/`, `CLAUDE.md`, `AGENTS.md` or `.github/` would be blocked.
- [ ] **Format the codebase once.** Most existing files don't follow `.prettierrc.json`, and the `format-on-edit` hook formats a whole file when Claude edits it, so the first edit of a file brings a large formatting diff. Run `npm run format` in its own `chore: format` PR, then add `npm run format:check` to `ci.yml`.
- [ ] **Review gate: root files.** `package.json`, `next.config.ts`, `eslint.config.mjs`, `playwright.config.ts`, `vitest.config.mts`, `CLAUDE.md` and `AGENTS.md` steer the build or the agent but aren't required reading for the Claude reviews, only a warning. Decide whether to add them to the required-folder regex in both review workflows (and to `.github/scripts/claude-review.test.sh`).
- [ ] **Pin the scanner images** in `security.yml` (gitleaks, semgrep, trivy) to versions or digests instead of `latest`.
- [ ] **More tests.** The starter tests cover `src/lib/domain.ts`, `src/lib/rbac.ts` and three smoke pages. Add unit tests for `src/lib/setup.ts`, `src/lib/export.ts` and the api layer (`mutate()` rollback), and e2e tests for the main CI create/edit flow.
- [ ] Known limits of the Claude review gate carried over from agent-console: see agent-console's `docs/follow-ups.md`, section on the review gate (workflow files from an old base, config files after a base change, token scrubbing).
