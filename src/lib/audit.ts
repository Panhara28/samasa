import { PAGES } from "@/lib/nav";
import type { AuditEvent, AuditSubject, Capability } from "@/types";

/** How each kind of audited thing is named on screen. */
export const SUBJECT_LABEL: Record<AuditSubject, string> = {
  ci: "CI",
  ciType: "CI type",
  workflow: "Workflow",
  problem: "Problem",
  haNode: "Cluster node",
  incident: "Incident",
  change: "Change",
  service: "Business service",
  scan: "Discovery scan",
  precedence: "Source precedence",
  license: "License",
  baseline: "Baseline",
  vulnerability: "Vulnerability",
  integration: "Integration",
  apiKey: "API key",
  approval: "Approval",
  backup: "Backup",
  tenant: "Tenant",
  credential: "Credential",
  user: "User",
  role: "Role",
  objective: "Objective",
  auditSlot: "Audit slot",
  training: "Training",
  policy: "Policy",
};

/** The icon for a kind of audited thing that isn't a CI (a CI uses its type's icon). */
export const SUBJECT_ICON: Record<Exclude<AuditSubject, "ci">, string> = {
  ciType: "shapes",
  workflow: "workflow",
  problem: "bug",
  haNode: "heart-pulse",
  incident: "siren",
  change: "git-pull-request",
  service: "briefcase",
  scan: "radar",
  precedence: "git-merge",
  license: "key-round",
  baseline: "git-compare",
  vulnerability: "shield-alert",
  integration: "plug",
  apiKey: "key-round",
  approval: "badge-check",
  backup: "database-backup",
  tenant: "landmark",
  credential: "lock",
  user: "users",
  role: "users",
  objective: "list-checks",
  auditSlot: "list-checks",
  training: "book-open",
  policy: "book-open",
};

/** The page each kind of audited thing is managed on. */
export const SUBJECT_PAGE: Record<AuditSubject, string> = {
  ci: "/cis",
  ciType: "/ci-types",
  workflow: "/workflows",
  problem: "/problems",
  haNode: "/health",
  incident: "/incidents",
  change: "/changes",
  service: "/services",
  scan: "/discovery",
  precedence: "/reconciliation",
  license: "/licenses",
  baseline: "/baselines",
  vulnerability: "/vulnerabilities",
  integration: "/integrations",
  apiKey: "/integrations",
  approval: "/workflows",
  backup: "/backup",
  tenant: "/tenants",
  credential: "/security",
  user: "/users",
  role: "/users",
  objective: "/governance",
  auditSlot: "/governance",
  training: "/governance",
  policy: "/governance",
};

/**
 * May someone see this entry? Only if their role can open the page its subject is managed on, so
 * changes to admin settings (integrations, credentials, users and roles, backups) stay with admins.
 */
export function auditVisible(
  e: Pick<AuditEvent, "subject">,
  can: (capability: Capability) => boolean,
): boolean {
  const page = Object.values(PAGES).find((p) => p.href === SUBJECT_PAGE[e.subject]);
  return !page?.cap || can(page.cap);
}

/** Where to see what an event is about, or null once it is deleted. */
export function subjectHref(
  e: Pick<AuditEvent, "subject" | "subjectId" | "action">,
): string | null {
  if (e.action === "delete") return null;
  switch (e.subject) {
    case "ci":
      return `/cis/${e.subjectId}`;
    case "problem":
      return `/problems?id=${encodeURIComponent(e.subjectId)}`;
    case "ciType":
      return "/ci-types";
    case "workflow":
      return "/workflows";
    case "haNode":
      return "/health";
    case "incident":
    case "change":
      return `/${e.subject}s?id=${encodeURIComponent(e.subjectId)}`;
    case "service":
      return "/services";
    case "scan":
      return "/discovery";
    case "precedence":
      return "/reconciliation";
    case "license":
      return "/licenses";
    case "baseline":
      return "/baselines";
    case "vulnerability":
      return "/vulnerabilities";
    case "integration":
    case "apiKey":
      return "/integrations";
    case "approval":
      return "/workflows";
    case "backup":
      return "/backup";
    case "tenant":
      return "/tenants";
    case "credential":
      return "/security";
    case "user":
    case "role":
      return "/users";
    case "objective":
    case "auditSlot":
    case "training":
    case "policy":
      return "/governance";
  }
}

/**
 * A short text for one entry of a list: an attribute as its label, type, whether it is required and
 * its options; anything else as text.
 */
function entry(x: unknown): string {
  if (!x || typeof x !== "object") return String(x);
  if (!("label" in x)) {
    // Not an attribute: a comment by its text, anything else by its name or as JSON.
    const o = x as Record<string, unknown>;
    const named = [o.text, o.title, o.name].find((v) => typeof v === "string" && v);
    return typeof named === "string" ? named : JSON.stringify(x);
  }
  const { label, type, required, options } = x as {
    label: unknown;
    type?: unknown;
    required?: unknown;
    options?: unknown;
  };
  const parts = [
    type,
    required ? "required" : null,
    Array.isArray(options) && options.length ? options.join("/") : null,
  ].filter((p) => p !== null && p !== undefined && p !== "");
  return parts.length ? `${String(label)} (${parts.join(", ")})` : String(label);
}

/** A short text for a value in an audit event: text as is, a list by its entries, anything else as JSON. */
export function auditValue(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(entry).join(", ");
  return JSON.stringify(v) ?? "";
}

/**
 * Old and new text for a changed value. When the short texts read the same although the values
 * differ (a change the summary leaves out), both sides show the full value instead.
 */
export function auditChange(before: unknown, after: unknown): [string, string] {
  const [a, b] = [auditValue(before), auditValue(after)];
  return a === b ? [JSON.stringify(before) ?? "", JSON.stringify(after) ?? ""] : [a, b];
}

/** Fields whose values never go into the audit trail: only that they changed. */
const SECRET_FIELDS: ReadonlySet<string> = new Set(["token", "secret"]);

type AnyRow = { id: string };
/** A row's field by name: rows of every collection come through here. */
const get = (row: AnyRow, k: string): unknown => (row as Record<string, unknown>)[k];

/** What a row is called in the audit trail. */
export function rowName(row: AnyRow): string {
  for (const k of ["name", "title", "team", "source", "scope", "cve"]) {
    const v = get(row, k);
    if (typeof v === "string" && v) return v;
  }
  return row.id;
}

/**
 * The tenant an event about this row belongs to, so the tenant check and the views treat it like the
 * row: its own tenant; a tenant row itself; a user's single tenant. None for shared rows.
 */
export function rowTenant(row: AnyRow, subject: AuditSubject): string | undefined {
  const tenantId = get(row, "tenantId");
  if (typeof tenantId === "string" && tenantId) return tenantId;
  if (subject === "tenant") return row.id;
  const ids = get(row, "tenantIds");
  if (subject === "user" && !get(row, "allTenants") && Array.isArray(ids))
    return typeof ids[0] === "string" ? ids[0] : undefined;
  return undefined;
}

/** One audit event without its id, author and time, which the write adds. */
export type EventDraft = Pick<
  AuditEvent,
  | "subject"
  | "subjectId"
  | "subjectName"
  | "action"
  | "field"
  | "oldValue"
  | "newValue"
  | "tenantId"
>;

/**
 * The events for one row a write adds, changes or removes: create or delete by name, or one update
 * per changed field. Secret fields say only that they changed.
 */
export function rowEvents<R extends AnyRow>(
  subject: AuditSubject,
  before: R | undefined,
  after: R | undefined,
): EventDraft[] {
  const row = after ?? before;
  if (!row) return [];
  const tenantId = rowTenant(after ?? row, subject) ?? (before && rowTenant(before, subject));
  const base = {
    subject,
    subjectId: row.id,
    subjectName: rowName(row),
    ...(tenantId ? { tenantId } : {}),
  };
  if (!before)
    return [{ ...base, action: "create", field: null, oldValue: null, newValue: base.subjectName }];
  if (!after)
    return [{ ...base, action: "delete", field: null, oldValue: base.subjectName, newValue: null }];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (k) => k !== "id" && JSON.stringify(get(before, k)) !== JSON.stringify(get(after, k)),
  );
  return keys.map((k) => {
    const [oldValue, newValue] = SECRET_FIELDS.has(k)
      ? ["(hidden)", "(hidden, changed)"]
      : auditChange(get(before, k), get(after, k));
    return { ...base, action: "update", field: k, oldValue, newValue };
  });
}
