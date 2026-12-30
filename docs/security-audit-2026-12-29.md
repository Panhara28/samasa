# Security audit: 2026-12-29

Whole-repository audit of `main` at `8a60058`, following `.claude/skills/security-audit`.

**Status (2026-12-30):** the three MEDIUM findings are fixed: finding 1 in #39, finding 2 in #38 and finding 3 in #37. Self-approval of changes is blocked, by the user's decision. Findings 5 and 6 are fixed in #41. Finding 8 is fixed for broken stored data in #42 (the unknown-user fallback is recorded in `docs/follow-ups.md`). Finding 10 is fixed in #43: audit entries follow the page access of what they are about. Finding 7 is fixed: every response carries security headers (frame-ancestors, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy); a full script CSP with nonces is left for when the app has a backend. The other LOW and INFO findings are still open.

## Summary

| Severity | Count |
| -------- | ----- |
| CRITICAL | 0     |
| HIGH     | 0     |
| MEDIUM   | 3     |
| LOW      | 7     |
| INFO     | 4     |

**Overall risk: Low.** This is a client-only simulation, so every client-side check can be bypassed by someone editing their own browser. A real backend must enforce the same rules. No finding lets script or data from one user reach another user, and no real secret is exposed. The three MEDIUM findings are a CI hardening gap and two business actions that skip their checks and write no audit entry.

## Automated scans

| Tool                                     | Where        | Result               |
| ---------------------------------------- | ------------ | -------------------- |
| gitleaks                                 | CI on `main` | No leaks found       |
| semgrep (`p/default`, `p/owasp-top-ten`) | CI on `main` | No blocking findings |
| trivy fs                                 | CI on `main` | Clean                |
| npm audit `--omit=dev`                   | Local and CI | 0 vulnerabilities    |

## Findings

| #   | Severity | Location                                                                   | Issue                                                                                                                                                                    | Exploit scenario                                                                                                                                                                                                                        | Fix                                                                                                                                                    | Effort |
| --- | -------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 1   | MEDIUM   | `.github/workflows/claude.yml`                                             | The `@claude` job has write permissions and keeps the checkout token in `.git/config`. The `issue_comment` and `issues: assigned` triggers have no fork or author check. | A maintainer comments `@claude fix the tests` on a fork PR, and the agent runs the attacker's test config with a write token. Assigning an outsider's issue that mentions `@claude` feeds untrusted text to an agent with write access. | Refuse PRs whose head repo is a fork. Allow only OWNER, MEMBER or COLLABORATOR authors. Drop the `assigned` trigger. Set `persist-credentials: false`. | S      |
| 2   | MEDIUM   | `src/lib/api/operations.ts` `resolveDrift`                                 | Accepting drift rewrites the approved baseline without checking the `approve` capability and writes no audit entry. The page only checks CI edit rights.                 | A CI Owner accepts drift on their own CI, the baseline silently takes the drifted value, and the Audit Trail shows nothing.                                                                                                             | Require `approve` inside the write, and record the baseline and drift changes.                                                                         | S      |
| 3   | MEDIUM   | `src/lib/api/operations.ts` `decideChange`                                 | Approving or rejecting a change writes no audit entry and allows any state change, for example Rejected to Approved. Self-approval isn't blocked.                        | An approver flips a rejected change to Approved, or approves their own request, and nothing records who decided.                                                                                                                        | Allow only Pending to Approved or Rejected, record the decision, and decide whether to refuse self-approval.                                           | S      |
| 4   | LOW      | `operations.ts` `finishScan`, `mergeConflict`, `ignoreConflict`            | No capability check inside the write and no audit entry. Only the page protects them.                                                                                    | A path that reaches these functions changes scan results, a CI's last-seen time or conflict status.                                                                                                                                     | Check `discovery` inside the write and record audit entries.                                                                                           | S      |
| 5   | LOW      | `src/components/views/import-export.tsx`                                   | No file size limit; the whole file is parsed before rows are capped. A CSV header named `constructor` crashes the Import page.                                           | A user imports a crafted or very large file and their own tab freezes or crashes.                                                                                                                                                       | Reject files over about 10 MB, parse only the rows needed, read cells with `Object.hasOwn`, cap cell length.                                           | S      |
| 6   | LOW      | `src/components/views/guide.tsx:230`                                       | `key in GUIDE_MAP` accepts inherited keys.                                                                                                                               | A link to `/guide?m=constructor` always shows the error screen.                                                                                                                                                                         | Use `Object.hasOwn(GUIDE_MAP, key)`.                                                                                                                   | S      |
| 7   | LOW      | `next.config.ts`                                                           | No security headers: CSP, frame-ancestors, nosniff, Referrer-Policy.                                                                                                     | Another site frames the demo and tricks a user into clicking destructive buttons.                                                                                                                                                       | Add `headers()`, or set them in the hosting config.                                                                                                    | S–M    |
| 8   | LOW      | `src/stores/db.ts`, `providers.tsx`, `use-tenant.ts`, `use-permissions.ts` | Stored data isn't validated on load, and there's no `global-error.tsx`. An unknown session user reads as the admin. Writes are already refused with 401.                 | Corrupt or old browser storage white-screens the app until storage is cleared by hand.                                                                                                                                                  | Validate stored data with zod and fall back to the seed; add a global error page with a reset; show nothing to an unknown user.                        | M      |
| 9   | LOW      | `SavedView` in `src/types`, `ci-explorer.tsx`                              | Saved views have no owner or tenant, so every user in every tenant sees them.                                                                                            | A Tenant A user saves a view called "Acme payroll DBs", and Tenant B users see its name and search.                                                                                                                                     | Add an owner and tenant (data model change) and scope reads.                                                                                           | M      |
| 10  | LOW      | `src/lib/audit.ts`, `/audit` route                                         | Audit entries about shared admin settings have no tenant, and the Audit Trail has no capability gate.                                                                    | A Helpdesk user reads integration endpoint changes, credential names and role permission changes. Secret values stay hidden.                                                                                                            | Show shared-setting entries only to roles that can open that setting's page.                                                                           | S      |
| 11  | INFO     | `notificationsApi`, `app-header.tsx`                                       | Notifications have no write rule, and the bell follows any `href`, including external URLs. Nothing writes notifications today.                                          | If a feature later creates notifications, one could point everyone at a phishing site.                                                                                                                                                  | Accept only hrefs that start with `/` but not `//`, and give `notificationsApi` a rule.                                                                | S      |
| 12  | INFO     | `package.json` (`xlsx` from the SheetJS CDN)                               | Installed from a URL, so npm audit and Dependabot don't track it. Version 0.20.3 has the known fixes.                                                                    | Future SheetJS advisories go unnoticed.                                                                                                                                                                                                 | Watch SheetJS advisories by hand; add Dependabot for npm and GitHub Actions.                                                                           | S      |
| 13  | INFO     | `src/components/views/scan.tsx`                                            | The QR scan page skips the CI-type view permission that the CI page checks.                                                                                              | A role without view rights on a CI type sees a CI's name, owner and IP through `/scan?ci=`.                                                                                                                                             | Add the `canType("view")` check.                                                                                                                       | S      |
| 14  | INFO     | `setup-task.tsx` → `setup.ts` `practiceCsv`                                | The practice file picks owners from all users, not only the ones the user can see. It only runs in the one-tenant setup journey.                                         | Negligible today.                                                                                                                                                                                                                       | Pass the tenant-scoped user list.                                                                                                                      | S      |

## Ruled out

- `dangerouslySetInnerHTML` in `src/components/ui/chart.tsx`: all three chart configs are fixed in code, so no user data reaches the style tag.
- Prototype pollution through a `__proto__` CSV header: assigning a string to `__proto__` does nothing, and rows are built as own properties.
- `__proto__` in XLSX files: SheetJS 0.20.3 includes the fix.
- `javascript:` URLs through `router.push`: Next.js 16 blocks them.
- `Math.random` in the mock API: it only drives simulated latency, health and scans, never a secret.
- Notification `href` as XSS: it's only passed to `router.push`, never rendered as a link.

## Checked and fine

- Every CSV export goes through `toCsv`, which guards headers and values against formula injection. There's no XLSX export.
- Imported rows are matched against known types, statuses, environments and owners, IPs are checked, and every save checks role and tenant again inside the write.
- Every generic save checks role and tenant inside the write, so a replay checks again. Unknown users are refused with 401.
- Reads are scoped by tenant, including users, CI links, search, pickers, the bell and the API explorer.
- API key tokens and credential secrets are random demo values, masked in the UI, admin-only, and never written to the audit trail or an export.
- Mock data uses `SIM-CVE-` ids, `@example.com` emails and `demo-*` secrets, with no public IPs.
- CI: actions are pinned to SHAs and scanner images to digests, default permissions are read-only, event values reach scripts only through `env`, and the review jobs skip forks and run with read-only tokens.

## Top 5 fixes, in priority order

1. Harden the `@claude` workflow (finding 1). It's a CI change, so it needs your OK.
2. Check and audit change decisions, allowing only Pending to Approved or Rejected (finding 3). The self-approval rule needs your decision.
3. Check `approve` and audit drift acceptance (finding 2).
4. Hide shared-setting audit entries from roles that can't open those settings (finding 10).
5. Harden the import page and guide links against crafted input (findings 5 and 6).

## Tools not available locally

gitleaks, semgrep, trivy and actionlint aren't installed on this machine. The first three run in CI on every push, and this report uses their latest results on `main`. actionlint has no CI run, so the workflows were checked by hand.
