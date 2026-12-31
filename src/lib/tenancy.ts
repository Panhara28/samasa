import type { CollectionKey, Database, Tenant, User } from "@/types";

/** The header's "All tenants" choice. For a user limited to some tenants it means all of theirs. */
export const ALL_TENANTS = "all";

/** What `tenantOutside` returns for a change to shared data, which only users of every tenant may make. */
export const SHARED_DATA = "shared";

/**
 * Collections without a tenant whose rows affect every tenant. Notifications and saved views are left
 * out on purpose: they follow their own optional `tenantId` (without one they are for everyone, and
 * `canChangeSavedView` keeps such views to users of every tenant).
 */
export const SHARED_COLLECTIONS: ReadonlySet<CollectionKey> = new Set<CollectionKey>([
  "ciTypes",
  "roles",
  "precedence",
  "vulnerabilities",
  "integrations",
  "apiKeys",
  "workflows",
  "approvals",
  "backups",
  "credentials",
  "haNodes",
  "objectives",
  "auditSlots",
  "training",
  "policies",
]);

/** The CI-list fields of shared rows that follow CIs being deleted or restored. */
const CI_LISTS = ["affectedCiIds"] as const;

type Member = Pick<User, "tenantIds" | "allTenants">;

/** The tenants a user may work in, or null when they may work in every tenant. */
export function userTenants(user: Member): ReadonlySet<string> | null {
  // Only the explicit flag means every tenant: an empty list means none, so removing tenants never
  // makes a user global.
  return user.allTenants ? null : new Set(user.tenantIds);
}

/** May the user see and change rows of this tenant? Rows without a tenant are shared by everyone. */
export function canUseTenant(user: Member, tenantId: string | undefined): boolean {
  if (tenantId === undefined) return true;
  const mine = userTenants(user);
  return !mine || mine.has(tenantId);
}

/**
 * May `viewer` see `other`? Yes when they share a tenant. Someone who works in every tenant shares one
 * with everybody.
 */
export function sharesTenant(viewer: Member, other: Member): boolean {
  const a = userTenants(viewer);
  const b = userTenants(other);
  if (!a || !b) return true;
  return [...a].some((t) => b.has(t));
}

/** The header's choice as it applies to this user: a tenant they can't use falls back to all of theirs. */
export function effectiveTenant(user: Member, selected: string): string {
  return selected !== ALL_TENANTS && canUseTenant(user, selected) ? selected : ALL_TENANTS;
}

/** Is a row of `rowTenant` shown when the header says `selected`? */
export function inScope(user: Member, selected: string, rowTenant: string | undefined): boolean {
  if (rowTenant === undefined) return true;
  const active = effectiveTenant(user, selected);
  return active === ALL_TENANTS ? canUseTenant(user, rowTenant) : rowTenant === active;
}

/** The tenants the switcher offers this user, in the tenants' own order. */
export function visibleTenants(user: Member, tenants: Tenant[]): Tenant[] {
  return tenants.filter((t) => t.active && canUseTenant(user, t.id));
}

/**
 * The tenant a new row goes to: the one picked in the header, or else the user's first active tenant.
 * Falls back to the first active tenant for a user who may use every tenant.
 */
export function defaultTenant(user: Member, selected: string, tenants: Tenant[]): string {
  const active = effectiveTenant(user, selected);
  if (active !== ALL_TENANTS) return active;
  const first = visibleTenants(user, tenants)[0]?.id;
  // A limited user whose tenants are all paused has nowhere to add rows.
  return first ?? (userTenants(user) ? "" : (tenants[0]?.id ?? ""));
}

type Row = {
  id?: string;
  tenantId?: string;
  tenantIds?: string[];
  allTenants?: boolean;
  subject?: string;
  subjectId?: string;
  ciId?: string;
  ciIds?: string[];
  supportingCiIds?: string[];
  affectedCiIds?: string[];
  sourceId?: string;
  targetId?: string;
};

/** Collections whose rows always belong to one tenant: a row without one would show in every tenant. */
const TENANT_ROWS: ReadonlySet<CollectionKey> = new Set<CollectionKey>([
  "cis",
  "relationships",
  "audit",
  "incidents",
  "changes",
  "problems",
  "services",
  "scans",
  "conflicts",
  "licenses",
  "baselines",
  "drift",
]);

/** The CIs a row points at. */
const ciRefs = (row: Row): string[] =>
  [
    row.ciId,
    // An audit event about a CI points at that CI.
    row.subject === "ci" ? row.subjectId : undefined,
    row.sourceId,
    row.targetId,
    ...(row.ciIds ?? []),
    ...(row.supportingCiIds ?? []),
    ...(row.affectedCiIds ?? []),
  ].filter((x): x is string => typeof x === "string");

/** The tenants one row belongs to: a tenant row is its own; a user row covers the tenants it grants. */
function tenantsOfRow(key: CollectionKey, row: Row): string[] | "every" | "none" {
  if (key === "tenants") return row.id ? [row.id] : "none";
  if (key === "users") return row.allTenants ? "every" : (row.tenantIds ?? []);
  // An empty tenant is no tenant: on rows that need one, it would be outside everyone's tenants.
  if (!row.tenantId) return TENANT_ROWS.has(key) ? "every" : "none";
  return [row.tenantId];
}

/**
 * The first tenant a write touches that the user may not use, or null when the write stays inside the
 * user's tenants. A row counts when it is added, changed or removed, with its tenant before and after.
 * For a user limited to some tenants, a user row that grants every tenant is outside them too.
 */
export function tenantOutside(
  user: Member,
  before: Database,
  changes: Partial<Database>,
): string | null {
  const mine = userTenants(user);
  if (!mine) return null;
  const outside = (key: CollectionKey, row: Row): string | null => {
    const ts = tenantsOfRow(key, row);
    if (ts === "none") return null;
    if (ts === "every") return ALL_TENANTS;
    const bad = ts.find((t) => !mine.has(t));
    // An empty tenant id is outside everyone's tenants: never let it read as "no problem".
    return bad === undefined ? null : bad || ALL_TENANTS;
  };
  // A row the write adds or changes may only point at CIs of the user's tenants.
  const ciTenant = new Map<string, string>();
  for (const c of [...before.cis, ...(changes.cis ?? [])]) ciTenant.set(c.id, c.tenantId);
  const pointsOutside = (row: Row): string | null => {
    for (const id of ciRefs(row)) {
      const t = ciTenant.get(id);
      if (t !== undefined && !mine.has(t)) return t || ALL_TENANTS;
    }
    return null;
  };
  /**
   * A shared row may only change by gaining or losing CIs of the user's tenants (as when one of their CIs
   * is deleted or restored); anything else about shared data is for users of every tenant.
   */
  const onlyOwnCis = (was: Row, row: Row): boolean => {
    const keys = new Set([...Object.keys(was), ...Object.keys(row)]) as Set<keyof Row>;
    for (const k of keys) {
      if (JSON.stringify(was[k]) === JSON.stringify(row[k])) continue;
      if (!(CI_LISTS as readonly string[]).includes(k)) return false;
      const a: unknown = was[k];
      const b: unknown = row[k];
      const list = (v: unknown): v is string[] =>
        Array.isArray(v) && v.every((x) => typeof x === "string");
      if (!list(a) || !list(b) || new Set(b).size !== b.length) return false;
      // Only the user's own CIs may come or go; the others stay exactly as they were, in order.
      const theirs = (ids: string[]) => ids.filter((id) => !mine.has(ciTenant.get(id) ?? ""));
      if (JSON.stringify(theirs(a)) !== JSON.stringify(theirs(b))) return false;
    }
    return true;
  };
  for (const key of Object.keys(changes) as CollectionKey[]) {
    const next = changes[key] as Row[] | undefined;
    const prev = before[key] as Row[];
    if (!next || next === prev) continue;
    if (SHARED_COLLECTIONS.has(key)) {
      // Same rows, same order (precedence is the order): only a row's own CI list may change.
      if (next.length !== prev.length) return SHARED_DATA;
      for (const [i, row] of next.entries()) {
        const was = prev[i];
        if (row === was) continue;
        if (row.id !== was.id || !onlyOwnCis(was, row)) return SHARED_DATA;
      }
      continue;
    }
    const old = new Map<unknown, Row>();
    prev.forEach((row, i) => old.set(row.id ?? i, row));
    const kept = new Set<Row>();
    for (const [i, row] of next.entries()) {
      const was = old.get(row.id ?? i);
      // A write may copy rows it leaves alone, so a copy with the same content is not a change.
      if (was === row || (was && JSON.stringify(was) === JSON.stringify(row))) {
        kept.add(was);
        continue;
      }
      const hit = outside(key, row) ?? (was ? outside(key, was) : null) ?? pointsOutside(row);
      if (hit) return hit;
      if (was) kept.add(was);
    }
    for (const row of prev) {
      if (kept.has(row)) continue;
      const hit = outside(key, row);
      if (hit) return hit;
    }
  }
  return null;
}

/** Fields of tenant rows that give the row to a person. */
const PERSON_FIELDS = [
  "ownerId",
  "assigneeId",
  "reporterId",
  "requesterId",
  "approverId",
  "approvedBy",
] as const;

/**
 * Does a write give a row to someone who doesn't work in that row's tenant, or to an id that is no
 * one? Only new values count: a row that already points at someone, in the same tenant, keeps working.
 */
export function personOutside(before: Database, changes: Partial<Database>): boolean {
  const people = new Map<string, User>();
  for (const u of [...before.users, ...(changes.users ?? [])]) people.set(u.id, u);
  for (const key of Object.keys(changes) as CollectionKey[]) {
    if (!TENANT_ROWS.has(key)) continue;
    const next = changes[key] as unknown as (Row & Record<string, unknown>)[] | undefined;
    const prev = before[key] as unknown as (Row & Record<string, unknown>)[];
    if (!next || next === prev) continue;
    const old = new Map(prev.map((row) => [row.id, row]));
    for (const row of next) {
      const found = old.get(row.id);
      if (found === row) continue;
      // A row that moves tenant (or a new row that reuses an id) is checked in full.
      const was = found && found.tenantId === row.tenantId ? found : undefined;
      for (const field of PERSON_FIELDS) {
        const id = row[field];
        if (typeof id !== "string" || (was && id === was[field])) continue;
        const person = people.get(id);
        if (!person || !canUseTenant(person, row.tenantId)) return true;
      }
      // New notes must be written by people of the row's tenant too.
      const notes = row.comments;
      if (Array.isArray(notes)) {
        // An old note counts as old only with its own author: reusing an id or changing the author is new.
        const had = new Map(
          ((found?.comments as { id: string; userId: string }[] | undefined) ?? []).map((c) => [
            c.id,
            c.userId,
          ]),
        );
        for (const note of notes as { id: string; userId: string }[]) {
          if (had.get(note.id) === note.userId) continue;
          const author = people.get(note.userId);
          if (!author || !canUseTenant(author, row.tenantId)) return true;
        }
      }
    }
  }
  return false;
}
