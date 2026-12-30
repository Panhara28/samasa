import { z } from "zod";
import type { CollectionKey, Database } from "@/types";

/** Every collection the database holds; a stored copy must have them all. */
export const COLLECTIONS = [
  "ciTypes",
  "cis",
  "relationships",
  "audit",
  "users",
  "roles",
  "incidents",
  "changes",
  "problems",
  "services",
  "scans",
  "conflicts",
  "precedence",
  "licenses",
  "baselines",
  "drift",
  "vulnerabilities",
  "integrations",
  "apiKeys",
  "notifications",
  "workflows",
  "approvals",
  "backups",
  "tenants",
  "credentials",
  "haNodes",
  "objectives",
  "auditSlots",
  "training",
  "policies",
  "savedViews",
] as const satisfies readonly CollectionKey[];

const row = z.looseObject({ id: z.string() });
const stored = z.object({
  db: z.object(Object.fromEntries(COLLECTIONS.map((k) => [k, z.array(row)]))),
});

/**
 * Is this what the browser stored usable as the database? Every collection must be a list of rows
 * with an id, and there must be a user and a role to sign in as. Anything else (edited by hand, cut
 * short, from an old build) is dropped for the demo data rather than crashing every page.
 */
export function usableStored(value: unknown): value is { db: Database } {
  const parsed = stored.safeParse(value);
  return parsed.success && parsed.data.db.users.length > 0 && parsed.data.db.roles.length > 0;
}
