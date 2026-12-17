import type { Database } from "@/types";
import { createSeed } from "./seed";

/** A system on its first day: one admin, one tenant, the standard CI types and roles, and no records. */
export function createEmpty(now: Date = new Date()): Database {
  const seed = createSeed(now);
  const admin = seed.users[0];
  const at = now.toISOString();
  return {
    ...seed,
    users: [{ ...admin, lastLogin: at }],
    tenants: seed.tenants.slice(0, 1),
    cis: [],
    relationships: [],
    audit: [],
    incidents: [],
    changes: [],
    problems: [],
    services: [],
    scans: [],
    conflicts: [],
    licenses: [],
    baselines: [],
    drift: [],
    vulnerabilities: [],
    apiKeys: [],
    notifications: [],
    approvals: [],
    backups: [],
    credentials: [],
    objectives: [],
    integrations: seed.integrations.map((i) => ({
      ...i,
      connected: false,
      lastSync: null,
      synced: 0,
    })),
    workflows: seed.workflows.map((w) => ({ ...w, runs: 0, lastRun: at })),
    auditSlots: seed.auditSlots.map((a) => ({
      ...a,
      status: "Planned" as const,
      accuracy: null,
      auditorId: admin.id,
    })),
    training: [
      { id: "TR-1", team: "Setup team", course: "CMDB fundamentals", trained: 0, total: 3 },
    ],
    policies: seed.policies.map((p) => ({ ...p, updatedAt: at, updatedBy: admin.id })),
  };
}
