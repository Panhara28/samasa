import type { AuditEvent, AuditSubject } from "@/types";

/** How each kind of audited thing is named on screen. */
export const SUBJECT_LABEL: Record<AuditSubject, string> = {
  ci: "CI",
  ciType: "CI type",
  workflow: "Workflow",
  problem: "Problem",
  haNode: "Cluster node",
};

/** The icon for a kind of audited thing that isn't a CI (a CI uses its type's icon). */
export const SUBJECT_ICON: Record<Exclude<AuditSubject, "ci">, string> = {
  ciType: "shapes",
  workflow: "workflow",
  problem: "bug",
  haNode: "heart-pulse",
};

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
  }
}

/**
 * A short text for one entry of a list: an attribute as its label, type, whether it is required and
 * its options; anything else as text.
 */
function entry(x: unknown): string {
  if (!x || typeof x !== "object" || !("label" in x)) return String(x);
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
