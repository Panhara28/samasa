import { differenceInDays } from "date-fns";
import { humanize } from "@/lib/format";
import type {
  BusinessService,
  CI,
  CIType,
  Relationship,
  RelationType,
  Change,
  ChangeState,
} from "@/types";

/** The name people gave a field. Custom fields have generated keys, which mean nothing on screen. */
export const fieldLabel = (key: string, types: CIType[]): string =>
  types.flatMap((t) => t.attributes).find((a) => a.key === key)?.label ?? humanize(key);

const isFilled = (v: unknown) => v !== null && v !== undefined && v !== "";

export function missingFields(ci: CI, type: CIType | undefined): string[] {
  const missing: string[] = [];
  if (!ci.ownerId) missing.push("Owner");
  if (!isFilled(ci.location)) missing.push("Location");
  if (type && type.category !== "License" && type.category !== "Service" && !isFilled(ci.ipAddress))
    missing.push("IP address");
  if (!ci.purchaseDate) missing.push("Purchase date");
  if (!ci.warrantyExpiry) missing.push("Warranty expiry");
  for (const attr of type?.attributes ?? [])
    if (!isFilled(ci.attributes[attr.key])) missing.push(attr.label);
  return missing;
}

export function completeness(ci: CI, type: CIType | undefined): number {
  const total = 5 + (type?.attributes.length ?? 0);
  return Math.round(((total - missingFields(ci, type).length) / total) * 100);
}

export const STALE_DAYS = 30;
export const isStale = (ci: CI) =>
  ci.status !== "Retired" &&
  ci.status !== "Planned" &&
  differenceInDays(new Date(), new Date(ci.lastSeen)) > STALE_DAYS;

/** 0-100: average completeness with a penalty for stale records. */
export function qualityScore(cis: CI[]): number {
  if (!cis.length) return 0;
  const sum = cis.reduce(
    (n, ci) => n + (isStale(ci) ? ci.completenessScore * 0.7 : ci.completenessScore),
    0,
  );
  return Math.round(sum / cis.length);
}

export interface Neighbour {
  id: string;
  depth: number;
  via: RelationType;
  parentId: string;
}

/**
 * Walk the dependency graph breadth-first.
 * upstream   = things that rely on the start CIs (they break if the CI breaks)
 * downstream = things the start CIs rely on
 */
export function walk(
  startIds: string[],
  relationships: Relationship[],
  direction: "upstream" | "downstream" | "both",
  maxDepth: number,
  types?: ReadonlySet<RelationType>,
): Neighbour[] {
  const bySource = new Map<string, Relationship[]>();
  const byTarget = new Map<string, Relationship[]>();
  for (const r of relationships) {
    if (types && !types.has(r.type)) continue;
    bySource.set(r.sourceId, [...(bySource.get(r.sourceId) ?? []), r]);
    byTarget.set(r.targetId, [...(byTarget.get(r.targetId) ?? []), r]);
  }
  const seen = new Set(startIds);
  const out: Neighbour[] = [];
  let frontier = startIds;
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      const steps: { id: string; via: RelationType }[] = [];
      if (direction !== "downstream")
        for (const r of byTarget.get(id) ?? []) steps.push({ id: r.sourceId, via: r.type });
      if (direction !== "upstream")
        for (const r of bySource.get(id) ?? []) steps.push({ id: r.targetId, via: r.type });
      for (const step of steps) {
        if (seen.has(step.id)) continue;
        seen.add(step.id);
        out.push({ ...step, depth, parentId: id });
        next.push(step.id);
      }
    }
    frontier = next;
  }
  return out;
}

export interface ImpactResult {
  upstream: Neighbour[];
  downstream: Neighbour[];
  services: BusinessService[];
  riskScore: number;
}

export function analyseImpact(
  ciIds: string[],
  cis: CI[],
  relationships: Relationship[],
  services: BusinessService[],
  changeType: "Standard" | "Normal" | "Emergency",
): ImpactResult {
  const upstream = walk(ciIds, relationships, "upstream", 6);
  const downstream = walk(ciIds, relationships, "downstream", 2);
  const hit = new Set([...ciIds, ...upstream.map((n) => n.id)]);
  const affected = services.filter((s) => hit.has(s.ciId));
  const prod = cis.filter((c) => hit.has(c.id) && c.environment === "Prod").length;
  const base = { Standard: 5, Normal: 15, Emergency: 30 }[changeType];
  const critical = affected.filter((s) => s.criticality === "Critical").length;
  const riskScore = Math.min(
    100,
    base + Math.min(30, prod * 2) + affected.length * 10 + critical * 10,
  );
  return { upstream, downstream, services: affected, riskScore: ciIds.length ? riskScore : 0 };
}

export const riskLabel = (score: number) => (score >= 70 ? "High" : score >= 40 ? "Medium" : "Low");
export const cvssLabel = (score: number) =>
  score >= 9 ? "Critical" : score >= 7 ? "High" : score >= 4 ? "Medium" : "Low";

/** Would this user be deciding (approving or rejecting) a pending change they asked for? */
export function isOwnDecision(
  change: Pick<Change, "state" | "requesterId">,
  next: ChangeState,
  userId: string,
): boolean {
  return (
    change.state === "Pending" &&
    (next === "Approved" || next === "Rejected") &&
    change.requesterId === userId
  );
}

/**
 * Why this change can't move to `next` by this user, or null when it can. A pending change is
 * approved or rejected by someone other than its requester; an approved one is then implemented.
 */
export function changeStepRefusal(
  change: Pick<Change, "state" | "requesterId">,
  next: ChangeState,
  userId: string,
): string | null {
  if (change.state === "Pending" && (next === "Approved" || next === "Rejected"))
    return isOwnDecision(change, next, userId)
      ? "You can't approve or reject your own change. Another approver has to decide."
      : null;
  if (change.state === "Approved" && next === "Implemented") return null;
  return `A change that is ${change.state.toLowerCase()} can't become ${next.toLowerCase()}.`;
}

/**
 * The stored value for a date field from the form's day (`yyyy-MM-dd`). A day the person left as it was
 * keeps the stored value, time included, so saving a form doesn't record the date as changed.
 */
export function dateFieldValue(day: string, stored: string | null | undefined): string | null {
  if (!day) return null;
  if (stored && stored.slice(0, 10) === day) return stored;
  return new Date(day).toISOString();
}
