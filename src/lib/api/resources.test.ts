import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CollectionKey } from "@/types";
import { getDb } from "./client";
import * as api from "./operations";

// The generic per-collection writes check the same rule the page already enforces.
// Seed users: U-01 Admin, U-02 CMDB Manager, U-03 CI Owner, U-04 Helpdesk, U-05 Auditor, U-06 Read-only.
const NOW = new Date("2026-06-15T12:00:00Z");

beforeEach(() => {
  useDb.setState({ db: createSeed(NOW) });
  useSession.setState({ latency: false, simulateErrors: false, userId: "U-01" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface Writable {
  update: (id: string, changes: object) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

// [collection, its api, a role allowed by the page, a role the page shuts out, that role's name]
const guarded: [CollectionKey, Writable, string, string, string][] = [
  ["incidents", api.incidentsApi, "U-04", "U-05", "Auditor"],
  ["problems", api.problemsApi, "U-04", "U-05", "Auditor"],
  ["changes", api.changesApi, "U-04", "U-05", "Auditor"],
  ["scans", api.scansApi, "U-02", "U-03", "CI Owner"],
  ["precedence", api.precedenceApi, "U-02", "U-03", "CI Owner"],
  ["licenses", api.licensesApi, "U-03", "U-04", "Helpdesk"],
  ["baselines", api.baselinesApi, "U-02", "U-03", "CI Owner"],
  ["vulnerabilities", api.vulnerabilitiesApi, "U-02", "U-04", "Helpdesk"],
  ["integrations", api.integrationsApi, "U-01", "U-02", "CMDB Manager"],
  ["apiKeys", api.apiKeysApi, "U-01", "U-02", "CMDB Manager"],
  ["workflows", api.workflowsApi, "U-02", "U-04", "Helpdesk"],
  ["approvals", api.approvalsApi, "U-02", "U-03", "CI Owner"],
  ["backups", api.backupsApi, "U-01", "U-02", "CMDB Manager"],
  ["tenants", api.tenantsApi, "U-01", "U-02", "CMDB Manager"],
  ["credentials", api.credentialsApi, "U-01", "U-02", "CMDB Manager"],
  ["haNodes", api.haNodesApi, "U-01", "U-02", "CMDB Manager"],
  ["users", api.usersApi, "U-01", "U-02", "CMDB Manager"],
  ["roles", api.rolesApi, "U-01", "U-02", "CMDB Manager"],
  ["objectives", api.objectivesApi, "U-05", "U-04", "Helpdesk"],
  ["auditSlots", api.auditSlotsApi, "U-05", "U-04", "Helpdesk"],
  ["training", api.trainingApi, "U-05", "U-04", "Helpdesk"],
  ["policies", api.policiesApi, "U-05", "U-04", "Helpdesk"],
  ["ciTypes", api.ciTypesApi, "U-02", "U-03", "CI Owner"],
  ["services", api.servicesApi, "U-02", "U-04", "Helpdesk"],
];

const rows = (key: CollectionKey) => getDb()[key] as unknown as { id: string }[];

describe("generic writes", () => {
  it.each(guarded)(
    "%s refuses a role the page shuts out, and changes nothing",
    async (key, store, _ok, refused, role) => {
      useSession.setState({ userId: refused });
      const before = getDb();
      const id = rows(key)[0].id;
      await expect(store.update(id, {})).rejects.toMatchObject({ name: "ApiError", status: 403 });
      await expect(store.remove(id)).rejects.toThrow(`The ${role} role cannot change`);
      expect(getDb()).toEqual(before);
    },
  );

  it.each(guarded)("%s still lets a role the page allows write", async (key, store, allowed) => {
    useSession.setState({ userId: allowed });
    const id = rows(key)[0].id;
    await store.remove(id);
    expect(rows(key).some((r) => r.id === id)).toBe(false);
  });

  it("services: CI Owner may edit a service but not create or remove one", async () => {
    useSession.setState({ userId: "U-03" });
    const s = getDb().services[0];
    await api.servicesApi.update(s.id, { name: "Edited by owner" });
    expect(getDb().services[0].name).toBe("Edited by owner");
    await expect(api.servicesApi.create({ ...s, id: "SVC-NEW" })).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.servicesApi.remove(s.id)).rejects.toMatchObject({ status: 403 });
  });

  it.each([
    ["savedViews", api.savedViewsApi],
    ["notifications", api.notificationsApi],
  ] as [CollectionKey, Writable][])("%s stays open, even to Read-only", async (key, store) => {
    useSession.setState({ userId: "U-06" });
    const id = rows(key)[0].id;
    await store.remove(id);
    expect(rows(key).some((r) => r.id === id)).toBe(false);
  });
});
