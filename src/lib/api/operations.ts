import { isInternalHref } from "@/lib/links";
import { canUseTenant } from "@/lib/tenancy";
import { changeStepRefusal, completeness, isOwnDecision } from "@/lib/domain";
import {
  canChangeSavedView,
  canManageCiTypes,
  canOnCi,
  hasCapability,
  type Actor,
  canOnLicense,
} from "@/lib/rbac";
import type {
  BusinessService,
  Capability,
  CI,
  CIType,
  Change,
  ChangeState,
  Database,
  DiscoveredDevice,
  DriftEvent,
  Problem,
  Workflow,
  ReconciliationConflict,
  ScanRun,
  License,
  HaNode,
  Notification,
  SavedView,
} from "@/types";
import { auditEvent, auditRow, updateCi } from "./cis";
import { auditChange } from "@/lib/audit";
import {
  actorIn,
  ApiError,
  getDb,
  mutate,
  newId,
  nowIso,
  resource,
  type WriteRule,
} from "./client";

// Each rule matches what the page already enforces: a role that never sees an action can't make it
// through the api either. Collections without a rule are read-only here or open to everyone.
const cap = (c: Capability, what: string): WriteRule => ({
  allow: (a) => hasCapability(a, c),
  what,
});
const ADMIN = (what: string) => cap("admin", what);

// The app writes these through saveCiType, deleteCiType and saveService; same rules here.
export const ciTypesApi = resource(
  "ciTypes",
  { allow: canManageCiTypes, what: "CI types" },
  "ciType",
);
export const incidentsApi = resource("incidents", cap("tickets", "incidents"), "incident");
export const problemsApi = resource("problems", cap("tickets", "problems"), "problem");
/** The decision fields: only decideChange sets them, so its rules can't be sidestepped. */
const DECISION = ["state", "requesterId", "approverId", "decisionNote"] as const;
export const changesApi = resource(
  "changes",
  {
    ...cap("tickets", "changes"),
    // A new change starts pending, asked for by its creator; an edit leaves the decision alone.
    allowRow: (a, _db, before, after) => {
      const b = before as Change | undefined;
      const n = after as Change | undefined;
      if (!n) return true;
      if (!b)
        return (
          n.state === "Pending" &&
          n.requesterId === a.user.id &&
          n.approverId === null &&
          n.decisionNote === null
        );
      return DECISION.every((k) => b[k] === n[k]);
    },
    rowRefusal:
      "A new change starts pending and asked for by you, and its decision is made by approving or rejecting it.",
  },
  "change",
);
export const servicesApi = resource(
  "services",
  {
    // Like the page: create needs create, removing needs delete, any other change needs edit.
    allow: (a, kind) =>
      canOnCi(a, kind === "create" ? "create" : kind === "remove" ? "delete" : "edit", "service"),
    what: "business services",
  },
  "service",
);
export const scansApi = resource("scans", cap("discovery", "discovery scans"), "scan");
export const precedenceApi = resource(
  "precedence",
  cap("discovery", "source precedence"),
  "precedence",
);
export const licensesApi = resource(
  "licenses",
  {
    allow: (a) => canOnCi(a, "edit", "license-ci"),
    what: "licenses",
    // Like CIs: a role limited to its own CIs only touches licenses of its own CIs, before and after.
    allowRow: (a, db, before, after) =>
      [before, after].every((r) => !r || canOnLicense(a, "edit", r as License, db.cis)),
    rowRefusal: "You can only change licenses that cover CIs you own, and only those CIs.",
  },
  "license",
);
export const baselinesApi = resource("baselines", cap("approve", "baselines"), "baseline");
export const vulnerabilitiesApi = resource(
  "vulnerabilities",
  cap("approve", "vulnerabilities"),
  "vulnerability",
);
export const integrationsApi = resource("integrations", ADMIN("integrations"), "integration");
export const apiKeysApi = resource("apiKeys", ADMIN("API keys"), "apiKey");
// Any role (the tenant check still applies), but a notification only links inside the app.
export const notificationsApi = resource("notifications", {
  allow: () => true,
  what: "notifications",
  allowRow: (_a, _db, _before, after) => !after || isInternalHref((after as Notification).href),
  rowRefusal: "A notification can only link to a page in this app.",
});
export const workflowsApi = resource(
  "workflows",
  {
    allow: (a) => hasCapability(a, "admin") || hasCapability(a, "approve"),
    what: "workflows",
  },
  "workflow",
);
export const approvalsApi = resource("approvals", cap("approve", "approvals"), "approval");
export const backupsApi = resource("backups", ADMIN("backups"), "backup");
export const tenantsApi = resource("tenants", ADMIN("tenants"), "tenant");
export const credentialsApi = resource("credentials", ADMIN("credentials"), "credential");
export const haNodesApi = resource("haNodes", ADMIN("cluster nodes"), "haNode");
export const usersApi = resource("users", ADMIN("users"), "user");
export const rolesApi = resource("roles", ADMIN("roles"), "role");
export const objectivesApi = resource("objectives", cap("governance", "objectives"), "objective");
export const auditSlotsApi = resource("auditSlots", cap("governance", "audit slots"), "auditSlot");
export const trainingApi = resource("training", cap("governance", "training"), "training");
export const policiesApi = resource("policies", cap("governance", "policies"), "policy");
// Anyone may save a view of their own; the tenant check keeps it to the tenants they work in.
export const savedViewsApi = resource("savedViews", {
  allow: () => true,
  what: "saved views",
  allowRow: (a, _db, before, after) =>
    canChangeSavedView(a, before as SavedView | undefined, after as SavedView | undefined),
  rowRefusal:
    "You can only change your own saved views, and only users of every tenant can share one with every tenant.",
});

/**
 * Refuse a write the actor's role may not make, as the server would. The pages hide these actions
 * from such roles already; this stops a call that gets past the page. Run it inside the write, on
 * the data the write runs on, so a replay checks again.
 */
function allow(db: Database, ok: (actor: Actor) => boolean, action: string): void {
  const actor = actorIn(db);
  if (!ok(actor)) throw new ApiError(`The ${actor.role.name} role cannot ${action}.`, 403);
}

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
    const change = db.changes.find((c) => c.id === id);
    if (!change || !canUseTenant(actor.user, change.tenantId))
      throw new ApiError("That change no longer exists.", 404);
    const refusal = changeStepRefusal(change, state, actor.user.id);
    // Deciding your own change is a permission refusal; any other wrong step is a state conflict.
    if (refusal)
      throw new ApiError(refusal, isOwnDecision(change, state, actor.user.id) ? 403 : 409);
    // The decision names its approver; implementing it later keeps that name.
    const decided = state !== "Implemented";
    return {
      changes: db.changes.map((c) =>
        c.id === id
          ? {
              ...c,
              state,
              ...(decided ? { decisionNote: note, approverId: actor.user.id } : {}),
            }
          : c,
      ),
      audit: [
        auditEvent(
          "change",
          { id: change.id, name: change.title, tenantId: change.tenantId },
          "update",
          "state",
          change.state,
          state,
        ),
        ...db.audit,
      ],
    };
  });
}

/** The scan or conflict, if the actor may work on it: discovery rights, in one of their tenants. */
function discoveryRow<R extends { id: string; tenantId: string }>(
  db: Database,
  rows: R[],
  id: string,
  action: string,
): R {
  allow(db, (a) => hasCapability(a, "discovery"), action);
  const row = rows.find((r) => r.id === id);
  if (!row || !canUseTenant(actorIn(db).user, row.tenantId))
    throw new ApiError("That item no longer exists.", 404);
  return row;
}

export function finishScan(
  scanId: string,
  run: ScanRun,
  results: DiscoveredDevice[],
): Promise<void> {
  return mutate((db) => {
    const scan = discoveryRow(db, db.scans, scanId, "run discovery scans");
    const seen = new Set(results.map((d) => d.hostname));
    return {
      scans: db.scans.map((s) => (s.id === scanId ? { ...s, results, runs: [run, ...s.runs] } : s)),
      // A scan sees only its own tenant's CIs.
      cis: db.cis.map((c) =>
        seen.has(c.name) && c.tenantId === scan.tenantId ? { ...c, lastSeen: nowIso() } : c,
      ),
      audit: [
        auditEvent(
          "scan",
          scan,
          "update",
          "results",
          `${scan.results.length} devices`,
          `${results.length} devices`,
        ),
        ...db.audit,
      ],
    };
  });
}

/** May the actor settle this conflict? It must still be open. */
function openConflict(db: Database, id: string): ReconciliationConflict {
  const conflict = discoveryRow(db, db.conflicts, id, "resolve conflicts");
  if (conflict.status !== "Open")
    throw new ApiError(`That conflict was already ${conflict.status.toLowerCase()}.`, 409);
  return conflict;
}

export async function mergeConflict(
  conflict: ReconciliationConflict,
  picks: Record<string, "left" | "right">,
): Promise<void> {
  // Check first, so a refused merge doesn't change the CI; updateCi records the CI change. The CI
  // and the values come from the stored conflict, not from what the caller passed in.
  const stored = openConflict(getDb(), conflict.id);
  const changes: Partial<CI> = {};
  for (const f of stored.fields) {
    if (picks[f.field] !== "right") continue;
    Object.assign(changes, { [f.field]: f.right });
  }
  if (Object.keys(changes).length) await updateCi(stored.ciId, changes);
  await mutate((db) => {
    openConflict(db, conflict.id);
    return {
      conflicts: db.conflicts.map((c) => (c.id === conflict.id ? { ...c, status: "Merged" } : c)),
    };
  });
}
export const ignoreConflict = (id: string) =>
  mutate((db) => {
    openConflict(db, id);
    return {
      conflicts: db.conflicts.map((c) => (c.id === id ? { ...c, status: "Ignored" } : c)),
    };
  });

/** May the actor settle this drift this way? Throws the refusal the server would give. */
function checkDrift(db: Database, id: string, action: "Accepted" | "Reverted"): DriftEvent {
  const drift = db.drift.find((d) => d.id === id);
  if (!drift) throw new ApiError("That drift no longer exists.", 404);
  if (drift.status !== "Open")
    throw new ApiError(`That drift was already ${drift.status.toLowerCase()}.`, 409);
  const ci = db.cis.find((c) => c.id === drift.ciId);
  const actor = actorIn(db);
  // Both change the CI's record; accepting also changes the approved baseline, so it needs approve.
  if (!ci || !canOnCi(actor, "edit", ci.typeId, ci))
    throw new ApiError(`The ${actor.role.name} role cannot change this CI.`, 403);
  if (action === "Accepted" && !hasCapability(actor, "approve"))
    throw new ApiError(`The ${actor.role.name} role cannot change approved baselines.`, 403);
  return drift;
}

/**
 * Accept: the baseline takes the current value, approved by whoever accepts. Revert: the CI goes back
 * to the baseline value. Both are checked inside the write and recorded in the audit trail.
 */
export async function resolveDrift(
  input: DriftEvent,
  action: "Accepted" | "Reverted",
): Promise<void> {
  if (action === "Reverted") {
    // Check first, so a refused revert doesn't change the CI; updateCi records the CI change.
    const drift = checkDrift(getDb(), input.id, action);
    const ci = getDb().cis.find((c) => c.id === drift.ciId);
    const value =
      typeof ci?.attributes[drift.field] === "number" ? Number(drift.expected) : drift.expected;
    await updateCi(drift.ciId, { attributes: { [drift.field]: value } });
  }
  await mutate((db) => {
    const drift = checkDrift(db, input.id, action);
    const baseline = db.baselines.find((b) => b.id === drift.baselineId);
    // Accepting writes into the baseline, so it has to be there.
    if (action === "Accepted" && !baseline)
      throw new ApiError("That drift's baseline no longer exists.", 404);
    const approvedBy = actorIn(db).user.id;
    return {
      drift: db.drift.map((d) => (d.id === drift.id ? { ...d, status: action } : d)),
      ...(action === "Accepted" && baseline
        ? {
            baselines: db.baselines.map((b) =>
              b.id === baseline.id
                ? { ...b, snapshot: { ...b.snapshot, [drift.field]: drift.actual }, approvedBy }
                : b,
            ),
            audit: [
              auditEvent(
                "baseline",
                baseline,
                "update",
                drift.field,
                baseline.snapshot[drift.field] ?? drift.expected,
                drift.actual,
              ),
              ...db.audit,
            ],
          }
        : {}),
    };
  });
}

/**
 * Save a CI type, new or changed. Completeness scores of its CIs follow the new attributes, and a
 * new type gets permissions on every role: full for admin and manager, edit for owner, view for all.
 */
export function saveCiType(type: CIType): Promise<void> {
  return mutate((db) => {
    allow(db, canManageCiTypes, "change CI types");
    const old = db.ciTypes.find((t) => t.id === type.id);
    const isNew = !old;
    // One event for a new type; one per changed part of an existing one.
    const audit = !old
      ? [auditEvent("ciType", type, "create", null, null, type.name)]
      : (["name", "icon", "category", "description", "attributes"] as const)
          .filter((k) => JSON.stringify(old[k]) !== JSON.stringify(type[k]))
          .map((k) => auditEvent("ciType", type, "update", k, ...auditChange(old[k], type[k])));
    return {
      ...(audit.length ? { audit: [...audit, ...db.audit] } : {}),
      ciTypes: isNew ? [...db.ciTypes, type] : db.ciTypes.map((t) => (t.id === type.id ? type : t)),
      cis: db.cis.map((c) =>
        c.typeId === type.id ? { ...c, completenessScore: completeness(c, type) } : c,
      ),
      ...(isNew
        ? {
            roles: db.roles.map((r) => {
              const full = r.id === "admin" || r.id === "manager";
              return {
                ...r,
                permissions: {
                  ...r.permissions,
                  [type.id]: {
                    view: true,
                    create: full,
                    edit: full || r.id === "owner",
                    delete: full,
                  },
                },
              };
            }),
          }
        : {}),
    };
  });
}

export function deleteCiType(id: string): Promise<void> {
  return mutate((db) => {
    allow(db, canManageCiTypes, "delete CI types");
    const old = db.ciTypes.find((t) => t.id === id);
    return {
      ciTypes: db.ciTypes.filter((t) => t.id !== id),
      ...(old
        ? { audit: [auditEvent("ciType", old, "delete", null, old.name, null), ...db.audit] }
        : {}),
    };
  });
}

/**
 * Save a business service and keep its CI's depends_on links in step with its supporting CIs. Each
 * link added or removed is recorded in the audit trail on the service's CI. On an edit, the
 * service keeps the CI and tenant it already has, whatever the caller passes.
 */
export function saveService(input: BusinessService): Promise<void> {
  return mutate((db) => {
    const stored = db.services.find((x) => x.id === input.id);
    const isNew = !stored;
    // An edit keeps the service's CI and tenant: changing them would move its links to another CI.
    const s = stored ? { ...input, ciId: stored.ciId, tenantId: stored.tenantId } : input;
    allow(
      db,
      (a) => canOnCi(a, isNew ? "create" : "edit", "service"),
      isNew ? "create business services" : "edit business services",
    );
    const have = db.relationships.filter((r) => r.sourceId === s.ciId && r.type === "depends_on");
    const extra = s.supportingCiIds
      .filter((id) => !have.some((r) => r.targetId === id))
      .map((targetId) => ({
        id: newId("REL"),
        sourceId: s.ciId,
        targetId,
        type: "depends_on" as const,
        tenantId: s.tenantId,
      }));
    const removed = have.filter((r) => !s.supportingCiIds.includes(r.targetId));
    // Record link changes on the service's CI, as a manual relationship change is recorded.
    const source = db.cis.find((c) => c.id === s.ciId);
    const name = (id: string) => db.cis.find((c) => c.id === id)?.name ?? id;
    const audit = source
      ? [
          ...extra.map((r) => auditRow(source, "relate", r.type, null, name(r.targetId))),
          ...removed.map((r) => auditRow(source, "relate", r.type, name(r.targetId), null)),
        ]
      : [];
    return {
      services: isNew ? [...db.services, s] : db.services.map((x) => (x.id === s.id ? s : x)),
      relationships: [...db.relationships.filter((r) => !removed.includes(r)), ...extra],
      ...(audit.length ? { audit: [...audit, ...db.audit] } : {}),
    };
  });
}

/** A test run of a workflow. One with an approval step also raises a pending approval. */
export function runWorkflow(w: Workflow): Promise<void> {
  return mutate((db) => {
    allow(db, (a) => hasCapability(a, "admin") || hasCapability(a, "approve"), "run workflows");
    const requesterId = actorIn(db).user.id;
    const stored = db.workflows.find((x) => x.id === w.id);
    return {
      ...(stored
        ? {
            audit: [
              auditEvent(
                "workflow",
                stored,
                "update",
                "runs",
                String(stored.runs),
                String(stored.runs + 1),
              ),
              ...db.audit,
            ],
          }
        : {}),
      workflows: db.workflows.map((x) =>
        x.id === w.id ? { ...x, runs: x.runs + 1, lastRun: nowIso() } : x,
      ),
      ...(w.steps.some((s) => s.kind === "approve")
        ? {
            approvals: [
              {
                id: newId("APR"),
                workflowId: w.id,
                title: `Test run of ${w.name}`,
                requesterId,
                status: "Pending" as const,
                createdAt: nowIso(),
              },
              ...db.approvals,
            ],
          }
        : {}),
    };
  });
}

/** Link an incident to one problem, and take it off any other problem's list. */
export function linkIncidentToProblem(incidentId: string, problemId: string): Promise<void> {
  return mutate((db) => {
    allow(db, (a) => hasCapability(a, "tickets"), "link incidents to problems");
    // A relate event on each problem the incident joins or leaves.
    const audit = db.problems.flatMap((p) => {
      const had = p.incidentIds.includes(incidentId);
      if (p.id === problemId && !had)
        return [
          auditEvent("problem", { ...p, name: p.title }, "relate", "incidents", null, incidentId),
        ];
      if (p.id !== problemId && had)
        return [
          auditEvent("problem", { ...p, name: p.title }, "relate", "incidents", incidentId, null),
        ];
      return [];
    });
    return {
      ...(audit.length ? { audit: [...audit, ...db.audit] } : {}),
      incidents: db.incidents.map((i) => (i.id === incidentId ? { ...i, problemId } : i)),
      problems: db.problems.map((p) => ({
        ...p,
        incidentIds:
          p.id === problemId
            ? [...new Set([...p.incidentIds, incidentId])]
            : p.incidentIds.filter((x) => x !== incidentId),
      })),
    };
  });
}

/** Raise a problem, owned by whoever raises it, and point the incidents it groups at it. */
export function raiseProblem(problem: Problem): Promise<void> {
  return mutate((db) => {
    allow(db, (a) => hasCapability(a, "tickets"), "raise problems");
    return {
      audit: [
        auditEvent(
          "problem",
          { ...problem, name: problem.title },
          "create",
          null,
          null,
          problem.title,
        ),
        ...db.audit,
      ],
      problems: [{ ...problem, ownerId: actorIn(db).user.id }, ...db.problems],
      incidents: db.incidents.map((i) =>
        problem.incidentIds.includes(i.id) ? { ...i, problemId: problem.id } : i,
      ),
    };
  });
}

/**
 * Mark one notification read, or all the user may see when no id is given. Any role may do this;
 * notifications of tenants the user doesn't work in are left alone.
 */
export function markNotificationsRead(id?: string): Promise<void> {
  return mutate((db) => {
    const { user } = actorIn(db);
    return {
      notifications: db.notifications.map((n) =>
        (!id || n.id === id) && canUseTenant(user, n.tenantId) ? { ...n, read: true } : n,
      ),
    };
  });
}

/** First step of a failover drill: the primary stops answering. Admin only, like the rest of it. */
export function takeHaNodeOffline(id: string): Promise<void> {
  return mutate((db) => {
    allow(db, (a) => hasCapability(a, "admin"), "run a failover");
    const node = db.haNodes.find((n) => n.id === id);
    return {
      haNodes: db.haNodes.map((n) =>
        n.id === id ? { ...n, status: "Offline" as const, cpu: 0, memory: 0 } : n,
      ),
      ...(node && node.status !== "Offline"
        ? {
            audit: [
              auditEvent("haNode", node, "update", "status", node.status, "Offline"),
              ...db.audit,
            ],
          }
        : {}),
    };
  });
}

/** Simulated failover: the standby node becomes primary and the old primary becomes standby. */
export function swapHaRoles(primaryId: string, standbyId: string): Promise<void> {
  return mutate((db) => {
    allow(db, (a) => hasCapability(a, "admin"), "run a failover");
    const swapped = db.haNodes.filter((n) => n.id === standbyId || n.id === primaryId);
    const roleAfter = (n: HaNode): HaNode["role"] => (n.id === standbyId ? "Primary" : "Standby");
    return {
      audit: [
        ...swapped
          .filter((n) => n.role !== roleAfter(n))
          .map((n) => auditEvent("haNode", n, "update", "role", n.role, roleAfter(n))),
        ...db.audit,
      ],
      haNodes: db.haNodes.map((n) =>
        n.id === standbyId
          ? { ...n, role: "Primary" as const, cpu: 38, lagMs: 0 }
          : n.id === primaryId
            ? { ...n, role: "Standby" as const }
            : n,
      ),
    };
  });
}
