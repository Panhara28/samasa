import type { Integration, MonitorHealth } from "@/types";
import { hasCapability } from "@/lib/rbac";
import { actorIn, ApiError, mutate, nowIso } from "./client";

/**
 * Simulated sync. Monitoring connectors also refresh the health shown on CIs.
 *
 * Each CI's random result is kept in `rolls`, outside the write: if an earlier write fails and
 * this one is replayed, every CI gets the health the user already saw, not a new random value.
 */
export function syncIntegration(i: Integration) {
  const rolls = new Map<string, MonitorHealth | null>();
  const roll = (): MonitorHealth => {
    const n = Math.random();
    return n < 0.04 ? "critical" : n < 0.13 ? "warning" : "ok";
  };
  return mutate((db) => {
    const actor = actorIn(db);
    if (!hasCapability(actor, "admin"))
      throw new ApiError(`The ${actor.role.name} role cannot sync integrations.`, 403);
    const integrations = db.integrations.map((x) =>
      x.id === i.id
        ? {
            ...x,
            lastSync: nowIso(),
            synced:
              i.group === "Directory"
                ? db.users.filter((u) => u.source === "LDAP").length
                : x.synced + 1,
          }
        : x,
    );
    if (i.group !== "Monitoring") return { integrations };
    return {
      integrations,
      cis: db.cis.map((c) => {
        if (c.status !== "Active") return c;
        if (!rolls.has(c.id)) rolls.set(c.id, Math.random() < 0.3 ? roll() : null);
        const health = rolls.get(c.id);
        return health ? { ...c, health } : c;
      }),
    };
  });
}
