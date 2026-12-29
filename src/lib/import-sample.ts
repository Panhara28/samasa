import { personRef, toCsv } from "@/lib/export";
import { canUseTenant } from "@/lib/tenancy";
import type { User } from "@/types";

/**
 * Sample rows for the import page. The column names differ from ours on purpose, to show the column
 * mapping. Three rows have deliberate errors, as the Guide tutorial describes: an invalid IP address,
 * a missing name and an unknown type ("Network Switch").
 */
// prettier-ignore
const SAMPLE_ROWS: Record<string, string>[] = [
  ["pnh-srv-101", "Physical Server", "Active", "Prod", "Sokha Chan", "Phnom Penh DC1", "10.10.8.11"],
  ["pnh-srv-102", "Physical Server", "Active", "Prod", "Dara Kim", "Phnom Penh DC1", "10.10.8.12"],
  ["pnh-vm-uat-201", "Virtual Machine", "Planned", "UAT", "Sreymom Ly", "Phnom Penh DC2", "10.10.8.300"],
  ["", "Database", "Active", "Prod", "Lina Torres", "Phnom Penh DC1", "10.10.8.14"],
  ["pnh-sw-40", "Network Switch", "Active", "Prod", "Piseth Noun", "Phnom Penh DC1", "10.10.8.15"],
  ["pnh-db-postg-40", "Database", "Active", "Prod", "Lina Torres", "Phnom Penh DC2", "10.10.8.16"],
].map(([Hostname, type, State, Env, Responsible, Site, IP]) => ({
  Hostname,
  "CI Type": type,
  State,
  Env,
  Responsible,
  Site,
  IP,
}));

const SAMPLE_PEOPLE = ["Sokha Chan", "Dara Kim", "Sreymom Ly", "Lina Torres", "Piseth Noun"];

/**
 * The sample as CSV, using people who exist so the only errors are the three deliberate ones: a sample
 * person who isn't a user, or doesn't work in the tenant the rows go to, is swapped for an active user
 * who does.
 */
export function importSample(
  users: Pick<User, "name" | "email" | "active" | "tenantIds" | "allTenants">[],
  tenantId?: string,
): string {
  const fits = (u: Pick<User, "tenantIds" | "allTenants">) =>
    tenantId === undefined || canUseTenant(u, tenantId);
  const known = new Set(users.filter(fits).map((u) => u.name));
  const active = users.filter((u) => u.active && fits(u));
  const owner = new Map(
    SAMPLE_PEOPLE.map((name, i) => [
      name,
      known.has(name) || !active.length ? name : personRef(active[i % active.length]),
    ]),
  );
  return toCsv(
    SAMPLE_ROWS.map((row) => ({
      ...row,
      Responsible: owner.get(row.Responsible) ?? row.Responsible,
    })),
  );
}
