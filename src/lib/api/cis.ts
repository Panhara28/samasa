import { completeness } from "@/lib/domain";
import { canOnCi } from "@/lib/rbac";
import type {
  AuditAction,
  AuditEvent,
  CI,
  CrudAction,
  Database,
  RelationType,
  AuditSubject,
} from "@/types";
import { actorIn, ApiError, getActor, getDb, mutate, newId, nowIso } from "./client";

export type CiInput = Omit<CI, "id" | "completenessScore" | "createdAt" | "health" | "lastSeen">;

/**
 * Refuse with 403 unless the signed-in role may do this to every CI. Call it inside the write, with the
 * data the write runs on, so a replay checks again without any write that failed.
 */
function assertAllowed(db: Database, action: CrudAction, cis: Pick<CI, "typeId" | "ownerId">[]) {
  const actor = actorIn(db);
  if (cis.some((ci) => !canOnCi(actor, action, ci.typeId, action === "create" ? undefined : ci)))
    throw new ApiError(`The ${actor.role.name} role cannot ${action} this CI.`, 403);
}

/** One audit event about anything audited. Shared things (no tenant) record none. */
export function auditEvent(
  subject: AuditSubject,
  of: { id: string; name: string; tenantId?: string },
  action: AuditAction,
  field: string | null,
  oldValue: string | null,
  newValue: string | null,
): AuditEvent {
  return {
    id: newId("AUD"),
    subject,
    subjectId: of.id,
    subjectName: of.name,
    userId: getActor().user.id,
    action,
    field,
    oldValue,
    newValue,
    timestamp: nowIso(),
    ...(of.tenantId ? { tenantId: of.tenantId } : {}),
  };
}

/** One audit event about a CI. */
export const auditRow = (
  ci: Pick<CI, "id" | "name" | "tenantId">,
  action: AuditAction,
  field: string | null,
  oldValue: string | null,
  newValue: string | null,
): AuditEvent => auditEvent("ci", ci, action, field, oldValue, newValue);

const show = (db: Database, field: string, v: unknown): string =>
  field === "ownerId"
    ? (db.users.find((u) => u.id === v)?.name ?? "Unassigned")
    : v === null || v === undefined || v === ""
      ? "(empty)"
      : Array.isArray(v)
        ? v.join(", ")
        : String(v);

function diff(db: Database, before: CI, after: CI): AuditEvent[] {
  const events: AuditEvent[] = [];
  const fields = [
    "name",
    "status",
    "environment",
    "ownerId",
    "location",
    "ipAddress",
    "lifecycleStage",
    "purchaseDate",
    "warrantyExpiry",
    "tenantId",
    "tags",
  ] as const;
  for (const f of fields) {
    const [a, b] = [show(db, f, before[f]), show(db, f, after[f])];
    if (a !== b) events.push(auditRow(after, "update", f === "ownerId" ? "owner" : f, a, b));
  }
  for (const key of new Set([
    ...Object.keys(before.attributes),
    ...Object.keys(after.attributes),
  ])) {
    const [a, b] = [show(db, key, before.attributes[key]), show(db, key, after.attributes[key])];
    if (a !== b) events.push(auditRow(after, "update", key, a, b));
  }
  return events;
}

const score = (db: Database, ci: CI): CI => ({
  ...ci,
  completenessScore: completeness(
    ci,
    db.ciTypes.find((t) => t.id === ci.typeId),
  ),
});

export async function createCis(inputs: CiInput[]): Promise<CI[]> {
  assertAllowed(getDb(), "create", inputs); // fail fast with the right message
  // Ids, scores and audit rows are made inside the write, from the data it runs on. On a replay each
  // CI keeps the id it had if that id is still free, and takes the next free one only if another CI
  // now has it (say, a failed delete brought the highest id back). `created` keeps the latest run,
  // which is what the store holds.
  let created: CI[] = [];
  await mutate((d) => {
    assertAllowed(d, "create", inputs);
    const taken = new Set(d.cis.map((c) => c.id));
    let n = Math.max(0, ...d.cis.map((c) => Number(c.id.replace("CI-", "")) || 0));
    // First every CI keeps its id from the last run if it is still free, then the others take new
    // ones, so a CI that moves never takes the id another CI in the batch keeps.
    const before = created;
    const kept = inputs.map((_, i) => {
      const id = before[i]?.id;
      if (!id || taken.has(id)) return undefined;
      taken.add(id);
      return id;
    });
    const pick = (i: number) => {
      const own = kept[i];
      if (own) return own;
      let id: string;
      do id = `CI-${String(++n).padStart(4, "0")}`;
      while (taken.has(id));
      taken.add(id);
      return id;
    };
    created = inputs.map((input, i) =>
      score(d, {
        ...input,
        id: pick(i),
        completenessScore: 0,
        createdAt: nowIso(),
        lastSeen: nowIso(),
        health: input.status === "Active" ? "ok" : "unknown",
      }),
    );
    return {
      cis: [...created, ...d.cis],
      audit: [...created.map((ci) => auditRow(ci, "create", null, null, ci.name)), ...d.audit],
    };
  });
  return created;
}
export const createCi = async (input: CiInput) => (await createCis([input]))[0];

/**
 * The changes that editing these CIs makes to `db`: the CIs themselves and their audit entries. Checks
 * the actor may edit them. For use inside a write, so a larger action can save it with its own changes.
 */
export function ciEdit(
  db: Database,
  ids: string[],
  changes: Partial<CI>,
): Pick<Database, "cis" | "audit"> {
  const set = new Set(ids);
  assertAllowed(
    db,
    "edit",
    db.cis.filter((c) => set.has(c.id)),
  );
  const events: AuditEvent[] = [];
  const cis = db.cis.map((ci) => {
    if (!set.has(ci.id)) return ci;
    const next = score(db, {
      ...ci,
      ...changes,
      attributes: { ...ci.attributes, ...changes.attributes },
    });
    events.push(...diff(db, ci, next));
    return next;
  });
  return { cis, audit: [...events, ...db.audit] };
}

export async function updateCis(ids: string[], changes: Partial<CI>): Promise<void> {
  await mutate((db) => ciEdit(db, ids, changes));
}
export const updateCi = (id: string, changes: Partial<CI>) => updateCis([id], changes);

/** Delete CIs and everything that points at them. Resolves to a function that puts it all back. */
export async function deleteCis(ids: string[]): Promise<() => Promise<void>> {
  const gone = new Set(ids);
  const keep = (list: string[]) => list.filter((id) => !gone.has(id));
  // What Undo restores. Set inside the write, so a replay leaves the data the delete really removed.
  let before = getDb();
  let events: AuditEvent[] = [];
  await mutate((db) => {
    const doomed = db.cis.filter((c) => gone.has(c.id));
    assertAllowed(db, "delete", doomed);
    before = db;
    events = doomed.map((ci) => auditRow(ci, "delete", null, ci.name, null));
    return {
      cis: db.cis.filter((c) => !gone.has(c.id)),
      relationships: db.relationships.filter((r) => !gone.has(r.sourceId) && !gone.has(r.targetId)),
      incidents: db.incidents.map((x) => ({ ...x, ciIds: keep(x.ciIds) })),
      problems: db.problems.map((x) => ({ ...x, ciIds: keep(x.ciIds) })),
      changes: db.changes.map((x) => ({
        ...x,
        ciIds: keep(x.ciIds),
        impactedCiIds: keep(x.impactedCiIds),
      })),
      services: db.services
        .filter((s) => !gone.has(s.ciId))
        .map((s) => ({ ...s, supportingCiIds: keep(s.supportingCiIds) })),
      licenses: db.licenses.map((l) => ({ ...l, ciIds: keep(l.ciIds) })),
      vulnerabilities: db.vulnerabilities.map((v) => ({
        ...v,
        affectedCiIds: keep(v.affectedCiIds),
      })),
      baselines: db.baselines.filter((b) => !gone.has(b.ciId)),
      drift: db.drift.filter((d) => !gone.has(d.ciId)),
      conflicts: db.conflicts.filter((c) => !gone.has(c.ciId)),
      audit: [...events, ...db.audit],
    };
  });
  return () => restoreCis(before, gone, events);
}

/** Put removed rows back where they were in the list. */
function putBack<T extends { id: string }>(old: T[], now: T[], wanted: (row: T) => boolean): T[] {
  const present = new Set(now.map((x) => x.id));
  const rows = [...now];
  old.forEach((row, i) => {
    if (wanted(row) && !present.has(row.id)) rows.splice(Math.min(i, rows.length), 0, row);
  });
  return rows;
}

async function restoreCis(
  before: Database,
  gone: Set<string>,
  events: AuditEvent[],
): Promise<void> {
  const current = getDb();
  if (!events.every((e) => current.audit.some((a) => a.id === e.id)))
    throw new ApiError(
      "The data was reset after this deletion, so it can no longer be undone.",
      409,
    );
  if (current.cis.some((c) => gone.has(c.id)))
    throw new ApiError(
      "Another CI now uses the same ID, so this deletion can no longer be undone.",
      409,
    );
  await mutate((db) => {
    // Undo creates the CIs again, so it needs the right to create them.
    assertAllowed(
      db,
      "create",
      before.cis.filter((c) => gone.has(c.id)),
    );
    const cis = putBack(before.cis, db.cis, (c) => gone.has(c.id));
    const alive = new Set(cis.map((c) => c.id));
    const serviceIds = new Set(before.services.filter((s) => gone.has(s.ciId)).map((s) => s.id));
    // Re-attach only the restored CIs, so edits made to these records since the deletion are kept.
    const relink = (
      id: string,
      old: { id: string }[],
      read: (row: never) => string[],
      list: string[],
    ) => {
      const row = old.find((x) => x.id === id);
      return row
        ? [...list, ...read(row as never).filter((x) => gone.has(x) && !list.includes(x))]
        : list;
    };
    return {
      cis,
      relationships: putBack(
        before.relationships,
        db.relationships,
        (r) =>
          (gone.has(r.sourceId) || gone.has(r.targetId)) &&
          alive.has(r.sourceId) &&
          alive.has(r.targetId),
      ),
      incidents: db.incidents.map((x) => ({
        ...x,
        ciIds: relink(x.id, before.incidents, (r: typeof x) => r.ciIds, x.ciIds),
      })),
      problems: db.problems.map((x) => ({
        ...x,
        ciIds: relink(x.id, before.problems, (r: typeof x) => r.ciIds, x.ciIds),
      })),
      changes: db.changes.map((x) => ({
        ...x,
        ciIds: relink(x.id, before.changes, (r: typeof x) => r.ciIds, x.ciIds),
        impactedCiIds: relink(
          x.id,
          before.changes,
          (r: typeof x) => r.impactedCiIds,
          x.impactedCiIds,
        ),
      })),
      services: putBack(before.services, db.services, (s) => serviceIds.has(s.id)).map((s) => ({
        ...s,
        supportingCiIds: relink(
          s.id,
          before.services,
          (r: typeof s) => r.supportingCiIds,
          s.supportingCiIds,
        ).filter((id) => alive.has(id)),
      })),
      licenses: db.licenses.map((x) => ({
        ...x,
        ciIds: relink(x.id, before.licenses, (r: typeof x) => r.ciIds, x.ciIds),
      })),
      vulnerabilities: db.vulnerabilities.map((x) => ({
        ...x,
        affectedCiIds: relink(
          x.id,
          before.vulnerabilities,
          (r: typeof x) => r.affectedCiIds,
          x.affectedCiIds,
        ),
      })),
      baselines: putBack(before.baselines, db.baselines, (x) => gone.has(x.ciId)),
      drift: putBack(before.drift, db.drift, (x) => gone.has(x.ciId)),
      conflicts: putBack(before.conflicts, db.conflicts, (x) => gone.has(x.ciId)),
      audit: [
        ...before.cis
          .filter((c) => gone.has(c.id))
          .map((ci) => auditRow(ci, "create", "restored", null, ci.name)),
        ...db.audit,
      ],
    };
  });
}

export async function addRelationship(
  sourceId: string,
  targetId: string,
  type: RelationType,
): Promise<void> {
  const db = getDb();
  const source = db.cis.find((c) => c.id === sourceId);
  const target = db.cis.find((c) => c.id === targetId);
  if (!source || !target || source.id === target.id)
    throw new ApiError("Pick two different CIs.", 400);
  assertAllowed(db, "edit", [source]); // fail fast with the right message
  if (
    db.relationships.some(
      (r) => r.sourceId === sourceId && r.targetId === targetId && r.type === type,
    )
  )
    throw new ApiError("That relationship already exists.", 409);
  await mutate((d) => {
    assertAllowed(d, "edit", [d.cis.find((c) => c.id === sourceId) ?? source]);
    return {
      relationships: [
        ...d.relationships,
        { id: newId("REL"), sourceId, targetId, type, tenantId: source.tenantId },
      ],
      services: d.services.map((s) =>
        s.ciId === sourceId && !s.supportingCiIds.includes(targetId)
          ? { ...s, supportingCiIds: [...s.supportingCiIds, targetId] }
          : s,
      ),
      audit: [auditRow(source, "relate", type, null, target.name), ...d.audit],
    };
  });
}

export async function removeRelationship(id: string): Promise<void> {
  const db = getDb();
  const rel = db.relationships.find((r) => r.id === id);
  const source = db.cis.find((c) => c.id === rel?.sourceId);
  const target = db.cis.find((c) => c.id === rel?.targetId);
  if (!rel || !source) return;
  await mutate((d) => {
    assertAllowed(d, "edit", [d.cis.find((c) => c.id === source.id) ?? source]);
    return {
      relationships: d.relationships.filter((r) => r.id !== id),
      services: d.services.map((s) =>
        s.ciId === source.id
          ? { ...s, supportingCiIds: s.supportingCiIds.filter((x) => x !== rel.targetId) }
          : s,
      ),
      audit: [auditRow(source, "relate", rel.type, target?.name ?? rel.targetId, null), ...d.audit],
    };
  });
}
