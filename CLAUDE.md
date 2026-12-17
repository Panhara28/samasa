@AGENTS.md

# Engineering SOP for Claude: Atlas CMDB UI

This file is loaded automatically at the start of every Claude Code session.
What the product does and how the code is laid out is in `README.md`. Detailed procedures live in `.claude/skills/`.

## Project

- **Single app:** Next.js 16 (App Router), React 19, TypeScript, npm. Hosted as a static-style front end; there is **no backend**.
- **UI:** shadcn/ui (`base-nova` style on `@base-ui/react`), Tailwind CSS 4, lucide icons, recharts, `@xyflow/react` for graphs, TanStack Table.
- **State and data:** Zustand stores in `src/stores` (persisted to localStorage), deterministic mock data in `src/lib/mock`, and an async mock API layer in `src/lib/api` (latency, simulated errors, optimistic writes with rollback).
- **Forms and validation:** react-hook-form + zod.
- **Tests:** Vitest (unit, `src/**/*.test.ts`) and Playwright (e2e, `e2e/`).
- **Git and CI:** GitHub + GitHub Actions.

## Golden rules (never break these)

1. Never commit or print secrets. Never read `.env*` (except `.env.example`), `*.pem`, `*.key`, or `secrets/`.
2. Never push directly to `main`. All work goes through a branch and a pull request.
3. Never deploy or touch hosting or servers. Humans do that.
4. Never disable tests, linters, security checks, or hooks to make something pass.
5. Never add a dependency without asking first.
6. This is a simulation. Never add real network calls, real credentials, real personal data or real CVE IDs to the mock data (use `SIM-CVE-`). Never render user, imported or mock text with `dangerouslySetInnerHTML`. No secrets in `NEXT_PUBLIC_*` variables.
7. If a requirement is unclear or a change is risky, stop and ask before coding.
8. When the "Claude security review" check fails on a HIGH or CRITICAL finding or a BLOCK verdict, read the report, then fix the problem or explain the false positive in a new commit. Never just re-run the check.
9. Never approve workflow runs on fork PRs.

## Standard workflow (summary)

Follow the `feature-workflow` skill:

1. **Understand**: restate the task and its acceptance criteria.
2. **Plan**: use the `planner` subagent, and wait for approval if the plan adds dependencies, changes the data model in `src/types`, or touches CI.
3. **Branch**: `feat/<ticket>-<short-name>`, `fix/...`, or `chore/...`.
4. **Implement**: make small commits, and write tests with the code.
5. **Verify**: run the `test-runner` subagent.
6. **Security review**: run the `security-reviewer` subagent, and fix every HIGH or CRITICAL finding.
7. **PR**: fill in the template, including the test report and the security verdict.

## Definition of Done

- [ ] Acceptance criteria are met
- [ ] Tests added or updated, and all tests pass
- [ ] `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean
- [ ] `npm run test:e2e` passes when pages or components changed
- [ ] Security review done, with no open HIGH or CRITICAL findings
- [ ] README, the Guide text (`src/lib/guide.ts`) and tutorial pictures updated if a page changed
- [ ] No secrets, `console.log` debugging, or commented-out code

## Commands (run from the repo root)

- Install: `npm ci`
- Dev server: `npm run dev` (http://localhost:3000)
- Checks: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`
- E2E: `npm run test:e2e` (Playwright builds and starts the app on port 3100)
- Format: `npm run format` / `npm run format:check`

## Code conventions

- **Commits:** Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, `ci:`)
- **TypeScript:** `strict` mode. No `any` without a comment explaining why. Validate imported data (CSV/XLSX, pasted JSON, URL params) with zod.
- **Data model:** types live in `src/types/index.ts`. Change them there first, then the seed (`src/lib/mock/seed.ts`) and the empty system (`src/lib/mock/empty.ts`).
- **Reads and writes:** views read through `<Resource keys={[...]}>` (`src/components/cmdb/states.tsx`) and write only through functions in `src/lib/api` that use `mutate()`. Never write to `useDb` directly from a component. Keep the api function signatures backend-ready (see README "Swap in a real API").
- **Permissions:** check access with `src/lib/rbac.ts` / `use-permissions`, and record changes in the audit trail, the same way the existing api functions do.
- **Business rules:** pure functions in `src/lib/domain.ts` (or a new file in `src/lib`), each with unit tests.
- **Components:** one view per page in `src/components/views`, shared CMDB parts in `src/components/cmdb`, layout in `src/components/layout`. `src/components/ui` holds shadcn primitives: add them with `npx shadcn add`, don't hand-edit them.
- **Pages:** register every new route in `src/lib/nav.ts`, and add its tutorial to `src/lib/guide.ts`.
- **Text:** user-facing labels go through `useT()` (`src/lib/i18n.ts`).
- **Next.js:** read the relevant guide in `node_modules/next/dist/docs/` before using a Next.js API (see `AGENTS.md`).

## Security baseline

- OWASP Top 10 for the front end: XSS, open redirects, unsafe parsing of imported files, secrets in client code.
- Pin third-party GitHub Actions to a commit SHA.
