# Atlas CMDB: UI simulation (Phase 0)

A clickable CMDB front end. There is no backend, real authentication or network call: all data is mock data kept in your browser.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
npm run lint
```

## Development standard

Work follows the same Claude Code standard as agent-console. `CLAUDE.md` holds the rules, and `.claude/` holds the guardrail hooks, subagents and skills. Every change goes through a branch and a pull request, and CI must pass.

```bash
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm test             # Vitest unit tests (src/**/*.test.ts)
npm run test:e2e     # Playwright smoke tests (e2e/); first run: npx playwright install chromium
npm run format       # Prettier
```

Manual setup steps (repository secret, branch protection) are in `docs/follow-ups.md`.

## Try these first

- **First setup** shows what to fill in first, what comes next and why. Start with an empty system there to do it for real, with a coach on screen.
- **Guide** has a tutorial for every page. **Take a tour**, beside each page title, shows the same steps on the live screen.
- **⌘K** searches CIs, pages and actions.
- **User menu → Switch role** shows role-based access.
- **Building icon in the header** switches tenant. Each user sees and changes only the tenants set for them on the Users page.
- **Settings** has Khmer, light mode, simulated errors and Reset demo data.

## Pages

| Group               | Routes                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| Overview            | `/`, `/setup`, `/guide`                                                                             |
| Configuration       | `/cis`, `/cis/[id]`, `/relationships`, `/ci-types`, `/audit`                                        |
| Discovery           | `/import-export`, `/discovery`, `/reconciliation`, `/labels`, `/scan`                               |
| Service Management  | `/incidents`, `/changes`, `/problems`, `/services`, `/service-map`                                  |
| Lifecycle & Reports | `/lifecycle`, `/licenses`, `/data-quality`, `/reports`, `/baselines`, `/vulnerabilities`            |
| Administration      | `/integrations`, `/users`, `/workflows`, `/backup`, `/tenants`, `/security`, `/health`, `/settings` |
| Governance          | `/governance`                                                                                       |

## Structure

- `src/types`: data model
- `src/lib/mock`: deterministic seed data
- `src/lib/api`: async service layer (latency, errors, optimistic writes with rollback)
- `src/lib/domain.ts`: completeness, graph walk and change risk rules
- `src/lib/setup.ts`: the first-setup plan. Each task has its reason, steps and a `check` that reads the data and ticks it off.
- `src/lib/mock/empty.ts`: the empty system used by First setup
- `src/lib/guide.ts`: text of every tutorial, used by the Guide page and the on-screen tours
- `public/guide` and `src/lib/guide-shots.json`: tutorial pictures and the position of their numbers. Retake them if a page layout changes.
- `src/lib/nav.ts`: page titles, requirement badges and navigation
- `src/stores`: Zustand stores, saved to localStorage
- `src/components/views`: one view per page; `components/cmdb` holds shared parts

## Swap in a real API

Views read through `<Resource keys={[...]}>` and write through functions in `src/lib/api`.

1. In `src/lib/api/client.ts`, make `loadCollection(key)` fetch `/api/<key>` and put the rows in `useDb`.
2. Make `resource()` and the functions in `cis.ts` and `operations.ts` call your endpoints. Keep their signatures. `mutate()` can stay as the optimistic update and rollback step.
3. Remove `persist` and `createSeed` from `src/stores/db.ts`.
4. Enforce permissions, tenant isolation and audit logging on the server. The checks here are for demonstration only.
5. Replace the user switcher in `src/stores/session.ts` with real sign-in.

## Limits

- Scans, syncs, backups, failover, encryption and messages are simulated. Do not enter real secrets.
- CVE entries are invented and use `SIM-CVE-` IDs.
- Khmer covers navigation, some page descriptions and common labels, not all content. Tutorials are in English. Have a native speaker review it.

# sam-sa
