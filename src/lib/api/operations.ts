import type {
  CI,
  ChangeState,
  DiscoveredDevice,
  DriftEvent,
  ReconciliationConflict,
  ScanRun,
} from "@/types";
import { updateCi } from "./cis";
import { actorIn, ApiError, getDb, mutate, nowIso, resource } from "./client";

export const ciTypesApi = resource("ciTypes");
export const incidentsApi = resource("incidents");
export const problemsApi = resource("problems");
export const changesApi = resource("changes");
export const servicesApi = resource("services");
export const scansApi = resource("scans");
export const precedenceApi = resource("precedence");
export const licensesApi = resource("licenses");
export const baselinesApi = resource("baselines");
export const vulnerabilitiesApi = resource("vulnerabilities");
export const integrationsApi = resource("integrations");
export const apiKeysApi = resource("apiKeys");
export const notificationsApi = resource("notifications");
export const workflowsApi = resource("workflows");
export const approvalsApi = resource("approvals");
export const backupsApi = resource("backups");
export const tenantsApi = resource("tenants");
export const credentialsApi = resource("credentials");
export const haNodesApi = resource("haNodes");
export const usersApi = resource("users");
export const rolesApi = resource("roles");
export const objectivesApi = resource("objectives");
export const auditSlotsApi = resource("auditSlots");
export const trainingApi = resource("training");
export const policiesApi = resource("policies");
export const savedViewsApi = resource("savedViews");

/** Ticket ids are sequential, like a real service desk: INC-1045, CHG-2021... */
export function nextTicketId(key: "incidents" | "changes" | "problems"): string {
  const ids = getDb()[key].map((x) => x.id);
  const prefix = { incidents: "INC", changes: "CHG", problems: "PRB" }[key];
  const floor = { incidents: 1000, changes: 2000, problems: 300 }[key];
  return `${prefix}-${Math.max(floor, ...ids.map((id) => Number(id.split("-")[1]) || 0)) + 1}`;
}

/** Approve or reject a change. The check runs inside the write, so a replay checks again. */
export async function decideChange(
  id: string,
  state: ChangeState,
  note: string | null,
): Promise<void> {
  return mutate((db) => {
    const actor = actorIn(db);
    if (!actor.role.capabilities.approve)
      throw new ApiError(`The ${actor.role.name} role cannot approve changes.`, 403);
    return {
      changes: db.changes.map((c) =>
        c.id === id ? { ...c, state, decisionNote: note, approverId: actor.user.id } : c,
      ),
    };
  });
}

export function finishScan(
  scanId: string,
  run: ScanRun,
  results: DiscoveredDevice[],
): Promise<void> {
  return mutate((db) => {
    const seen = new Set(results.map((d) => d.hostname));
    return {
      scans: db.scans.map((s) => (s.id === scanId ? { ...s, results, runs: [run, ...s.runs] } : s)),
      cis: db.cis.map((c) => (seen.has(c.name) ? { ...c, lastSeen: nowIso() } : c)),
    };
  });
}

export async function mergeConflict(
  conflict: ReconciliationConflict,
  picks: Record<string, "left" | "right">,
): Promise<void> {
  const changes: Partial<CI> = {};
  for (const f of conflict.fields) {
    if (picks[f.field] !== "right") continue;
    Object.assign(changes, { [f.field]: f.right });
  }
  if (Object.keys(changes).length) await updateCi(conflict.ciId, changes);
  await mutate((db) => ({
    conflicts: db.conflicts.map((c) => (c.id === conflict.id ? { ...c, status: "Merged" } : c)),
  }));
}
export const ignoreConflict = (id: string) =>
  mutate((db) => ({
    conflicts: db.conflicts.map((c) => (c.id === id ? { ...c, status: "Ignored" } : c)),
  }));

/** Accept: the baseline takes the current value. Revert: the CI goes back to the baseline value. */
export async function resolveDrift(
  drift: DriftEvent,
  action: "Accepted" | "Reverted",
): Promise<void> {
  if (action === "Reverted") {
    const ci = getDb().cis.find((c) => c.id === drift.ciId);
    const value =
      typeof ci?.attributes[drift.field] === "number" ? Number(drift.expected) : drift.expected;
    await updateCi(drift.ciId, { attributes: { [drift.field]: value } });
  }
  await mutate((db) => ({
    drift: db.drift.map((d) => (d.id === drift.id ? { ...d, status: action } : d)),
    baselines:
      action === "Accepted"
        ? db.baselines.map((b) =>
            b.id === drift.baselineId
              ? { ...b, snapshot: { ...b.snapshot, [drift.field]: drift.actual } }
              : b,
          )
        : db.baselines,
  }));
}
