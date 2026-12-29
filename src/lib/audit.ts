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

/** A short text for a value in an audit event: text as is, a list by its labels, anything else as JSON. */
export function auditValue(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v))
    return v
      .map((x) =>
        x && typeof x === "object" && "label" in x
          ? String((x as { label: unknown }).label)
          : String(x),
      )
      .join(", ");
  return JSON.stringify(v) ?? "";
}
