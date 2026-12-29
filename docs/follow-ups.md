# Follow-ups

Manual steps and open decisions for the Claude Code standard (copied from agent-console).

## Setup: done (2026-12-18)

The Claude Code setup is complete: the secret is set, `main` is protected with the five required checks listed below, and fork PR workflows need approval from all external contributors.

- [x] **Add the `CLAUDE_CODE_OAUTH_TOKEN` repository secret** (Settings → Secrets and variables → Actions). Create it with `claude setup-token`. The Claude review jobs (`claude-code-review.yml`, the Claude jobs in `security.yml`) and `@claude` mentions (`claude.yml`) fail without it.
- [x] **Protect `main`** (same settings as agent-console): require a pull request (0 approvals), require branches to be up to date, apply the rules to admins, block force pushes and deletion, and require these checks:
  - `Lint, typecheck, test, build`
  - `Web e2e (Playwright)`
  - `Secrets, SAST, dependencies, containers`
  - `Claude security review`
  - `Fork guard` (added once the Fork guard policy was on)

  `Claude code review` runs on every PR but isn't required, as in agent-console.

- [x] **Turn on Fork guard, then make it required.** Done on 2026-12-18: policy "Fork guard: allow pull_request_target" (Active, only `fork-guard.yml`, only `pull_request_target`); Fork guard passed on #9 and is now the 5th required check on `main`. Fork PR workflows need approval from all external contributors. The repo is public, and GitHub blocks `pull_request_target` there unless a policy allows it: Settings → Actions → Policies, add an active policy for `.github/workflows/fork-guard.yml` that allows only `pull_request_target`. Once `Fork guard` passes on a PR, add it to the required checks on `main`. Don't require it before that: a required check that never runs blocks every PR.
- [x] **Claude GitHub App: optional, not needed for the setup.** Install it (https://github.com/apps/claude, or `/install-github-app` in Claude Code) only if `@claude` mentions in PRs and issues should get answers (`claude.yml`). The PR reviews work without it.

### Standing rule

**Never approve workflow runs on fork PRs.** A fork PR brings its own copy of the workflows, so an approved run could report a fake pass. To accept outside work, read it, close the fork PR, and push the work to a branch in this repo with a new commit on top.

## Later

- [ ] **Enable "Require review from Code Owners" on `main` when a second reviewer joins.** Not before: GitHub doesn't let you approve your own PRs, so every PR touching `.claude/`, `CLAUDE.md`, `AGENTS.md` or `.github/` would be blocked.
- [x] **Format the codebase once.** Done: the whole codebase follows `.prettierrc.json` (except `src/components/ui`, kept as shadcn generates it), CI runs `npm run format:check`, and `.git-blame-ignore-revs` hides the formatting commit from blame.
- [ ] **Review gate: root files.** `package.json`, `next.config.ts`, `eslint.config.mjs`, `playwright.config.ts`, `vitest.config.mts`, `CLAUDE.md` and `AGENTS.md` steer the build or the agent but aren't required reading for the Claude reviews, only a warning. Decide whether to add them to the required-folder regex in both review workflows (and to `.github/scripts/claude-review.test.sh`).
- [x] **Pin the scanner images** in `security.yml`: gitleaks v8.30.1, semgrep 1.190.0 and trivy 0.77.0, each by version and digest. Dependabot does not see images used in `docker run`, so update them by hand: change the version and its digest together.
- [x] **More tests.** Covered so far: `domain.ts`, `rbac.ts`, `setup.ts`, `export.ts`, `import-sample.ts`, the api layer's optimistic writes and rollback (`src/lib/api/client.test.ts`), three smoke pages and the import sample page. The main CI flow is covered too: `e2e/ci-create-edit.spec.ts` adds a CI (with a bad IP and the type's required fields), edits it, and finds it after a reload.
- [x] **Practice and sample CSV files skip the formula guard.** Fixed: both are built with `toCsv` in `src/lib/export.ts`, which guards every value and header cell, and PapaParse quotes commas. A name the guard would change falls back to the type id or the email, so the files still import. Tests use hostile user and type names.
- [ ] **Re-importing an export keeps the guard's `'` prefix** (INFO, security review of `fix/csv-formula-guard`). Export CIs, re-import them, and a value such as `-edge-01` comes back as `'-edge-01`. Decide whether the importer should strip one leading `'` when the rest would be formula-like.
- [ ] **A user whose name and email both look like formulas** makes the practice file and sample show "No such user" for that row (INFO). Safe, just an import error. Optional: reject a leading `= + - @` in the user form's email check.
- [x] **The formula guard covers full-width and space-led values.** `isFormulaLike` in `src/lib/export.ts` also catches `＝ ＋ － ＠` and signs after leading whitespace (non-breaking and full-width spaces included). This was done without testing each spreadsheet app, because the extra prefix is harmless. No demo-data value is affected.
- [x] **Rollback can undo a concurrent write to the same row** (LOW). Fixed: when a write fails, `mutate()` rebuilds the data from before the oldest pending write and runs the other writes again, without the failed one (replay). Nothing of the failed write survives, not even inside nested objects such as permissions, and ids and times stay the same on replay. If the data was replaced outside `mutate()` meanwhile (loading, starting empty), it falls back to undoing by rows. Tests: `src/lib/api/client.test.ts`.
- [x] **Replay only fixes what a write computes inside `mutate()`** (LOW). Fixed: the permission checks (`assertAllowed`, `decideChange`) run inside the write against the data it runs on (`actorIn(db)`), and a replay drops a write that is no longer allowed. `deleteCis` builds its audit rows and Undo snapshot inside the write. A dropped write that is still waiting for the server rejects with the 403 and changes nothing more; Undo of a delete needs the right to create the CIs. A write that had already reported success before the replay dropped it shows a toast with the reason (`onWritesUndone` in `src/lib/api/client.ts`, shown by `Providers`).
- [x] **`createCis` picked the next CI id before the write** (LOW). Fixed: ids, scores and audit rows are made inside the write, and on a replay a new CI keeps its id unless another CI now has it (then it takes the next free one); `createCis` returns the rows the store holds. Known limit: only in that collision case, and only if the replay happens after `createCis` returned, the caller keeps an id the CI no longer has.
- [x] **Monitoring sync picked random health values inside its write** (INFO). It moved to `syncIntegration` in `src/lib/api/integrations.ts`, which keeps each CI's roll outside the write, so a replay shows the same health the user already saw.
- [x] **Pages wrote to the store themselves.** Eight saves (CI types, services, workflows, incidents, problems, notifications, HA failover) now go through functions in `src/lib/api/operations.ts`, with tests in `operations.test.ts`.
- [x] **Those eight saves checked no permissions.** Seven now refuse, with a 403 and no change, the roles their page hides them from, checked inside the write so a replay checks again. CI types use one shared rule, `canManageCiTypes` in `src/lib/rbac.ts`. `markNotificationsRead` stays open to everyone: the bell is one shared inbox.
- [x] **The generic `resource()` writes checked no permissions.** Each collection in `src/lib/api/operations.ts` now has a rule that matches what its page enforces (for example `tickets` for incidents, `admin` for users, `governance` for policies), checked inside every create, update, delete and replace. Saved views and notifications stay open to everyone. Tests are in `resources.test.ts`.
- [x] **Permission rules ignore the tenant** (INFO, from the security review of #21). Users now have `tenantIds` (empty = every tenant). Every write is checked inside `mutate()` against the signed-in user's tenants: rows added, changed, removed or moved, tenant rows by id, and user rows by the tenants they grant, so a user limited to some tenants can't widen anyone's. Reads, the tenant switcher and new-row defaults follow the same tenants. Stored demo data from before is reseeded (data version 5).
- [ ] **License edits ignore ownership** (INFO). The licenses rule, like the page, checks edit permission on the license type, so an `ownOnly` role such as CI Owner can edit any license. Decide whether licenses should follow CI ownership.
- [ ] **A replay checks whoever is signed in now** (INFO). If the demo user switches to a lower role while a write is pending and an earlier write then fails, the pending write is refused on replay. That only ever refuses more. A real backend checks each request as it arrives.
- [x] **A service edit could repoint its CI and tenant** (INFO, from the security review of #19). `saveService` now keeps the stored `ciId` and `tenantId` on an edit. Still open: `raiseProblem` takes the problem id from the caller; a backend should make ids inside the write. The requester and owner already come from the signed-in user.
- [x] **Service link changes are audited.** `saveService` records each added or removed `depends_on` link as a "relate" entry on the service's CI, as a manual relationship change is recorded.
- [ ] **The other saves in `operations.ts` write no audit entries** (INFO). Audit records must name a CI (`AuditEvent` in `src/types`), and CI types, workflows, problems and failovers aren't CIs. Auditing them needs a more general audit record: a data model change, decided on 2026-12-29 to leave for later. Refused attempts aren't logged either.
- [ ] Known limits of the Claude review gate carried over from agent-console: see agent-console's `docs/follow-ups.md`, section on the review gate (workflow files from an old base, config files after a base change, token scrubbing).
