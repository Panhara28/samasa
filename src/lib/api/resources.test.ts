import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CollectionKey } from "@/types";
import { getDb } from "./client";
import * as api from "./operations";
import { canUseTenant } from "@/lib/tenancy";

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
  ["licenses", api.licensesApi, "U-02", "U-04", "Helpdesk"],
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
    const user = getDb().users.find((u) => u.id === allowed)!;
    const id = rows(key).find((r) => canUseTenant(user, (r as { tenantId?: string }).tenantId))!.id;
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

  it("notifications stay open, even to Read-only", async () => {
    useSession.setState({ userId: "U-06" }); // Head Office
    // Notifications of another tenant stay that tenant's; pick one the user may see.
    const id = getDb().notifications.find(
      (r) => r.tenantId === undefined || r.tenantId === "T-1",
    )!.id;
    await api.notificationsApi.remove(id);
    expect(getDb().notifications.some((r) => r.id === id)).toBe(false);
  });
});

describe("saved views", () => {
  const view = (id: string, ownerId: string, tenantId?: string) => ({
    id,
    name: id,
    query: "status=Active",
    ownerId,
    tenantId,
  });
  const refused = { name: "ApiError", status: 403 };

  it("lets anyone, even Read-only, save and remove a view of their own in their tenant", async () => {
    useSession.setState({ userId: "U-06" }); // Head Office
    await api.savedViewsApi.create(view("SV-MINE", "U-06", "T-1"));
    expect(getDb().savedViews.some((v) => v.id === "SV-MINE")).toBe(true);
    await api.savedViewsApi.remove("SV-MINE");
    expect(getDb().savedViews.some((v) => v.id === "SV-MINE")).toBe(false);
  });

  it("refuses a view in another tenant, for every tenant, or in someone else's name", async () => {
    useSession.setState({ userId: "U-06" }); // Head Office
    const before = getDb();
    await expect(api.savedViewsApi.create(view("SV-X", "U-06", "T-2"))).rejects.toMatchObject(
      refused,
    );
    await expect(api.savedViewsApi.create(view("SV-X", "U-06"))).rejects.toMatchObject(refused);
    await expect(api.savedViewsApi.create(view("SV-X", "U-04", "T-1"))).rejects.toMatchObject(
      refused,
    );
    expect(getDb()).toEqual(before);
  });

  it("keeps the shared views and other people's views out of reach", async () => {
    useDb.setState((s) => ({
      db: { ...s.db, savedViews: [...s.db.savedViews, view("SV-HQ", "U-04", "T-1")] },
    }));
    useSession.setState({ userId: "U-06" }); // Head Office, like U-04
    const before = getDb();
    await expect(api.savedViewsApi.remove("SV-1")).rejects.toMatchObject(refused);
    await expect(api.savedViewsApi.update("SV-1", { name: "Mine now" })).rejects.toMatchObject(
      refused,
    );
    await expect(api.savedViewsApi.remove("SV-HQ")).rejects.toMatchObject(refused);
    await expect(api.savedViewsApi.update("SV-HQ", { ownerId: "U-06" })).rejects.toMatchObject(
      refused,
    );
    expect(getDb()).toEqual(before);
  });

  it("lets the admin share a view with every tenant and remove anyone's view", async () => {
    useDb.setState((s) => ({
      db: { ...s.db, savedViews: [...s.db.savedViews, view("SV-HQ", "U-04", "T-1")] },
    }));
    await api.savedViewsApi.create(view("SV-ALL", "U-01"));
    await api.savedViewsApi.remove("SV-HQ");
    const ids = getDb().savedViews.map((v) => v.id);
    expect(ids).toContain("SV-ALL");
    expect(ids).not.toContain("SV-HQ");
  });
});

describe("tenant scoping", () => {
  // U-04 Helpdesk works in Head Office (T-1); Regional Branches is T-2.
  const of = <T extends { tenantId: string }>(list: T[], tenantId: string) =>
    list.find((x) => x.tenantId === tenantId)!;
  /** Limit the admin to Head Office, so only the tenant decides. */
  const hqAdmin = () =>
    useDb.setState((s) => ({
      db: {
        ...s.db,
        users: s.db.users.map((u) =>
          u.id === "U-01" ? { ...u, allTenants: false, tenantIds: ["T-1"] } : u,
        ),
      },
    }));

  it("lets a user change rows of their own tenant", async () => {
    useSession.setState({ userId: "U-04" });
    const inc = of(getDb().incidents, "T-1");
    await api.incidentsApi.update(inc.id, { title: "Seen by HQ desk" });
    expect(getDb().incidents.find((i) => i.id === inc.id)!.title).toBe("Seen by HQ desk");
  });

  it("refuses changing, adding or removing another tenant's rows, and changes nothing", async () => {
    useSession.setState({ userId: "U-04" });
    const before = getDb();
    const inc = of(before.incidents, "T-2");
    const refused = { name: "ApiError", status: 403 };
    await expect(api.incidentsApi.update(inc.id, { title: "x" })).rejects.toMatchObject(refused);
    await expect(api.incidentsApi.remove(inc.id)).rejects.toThrow(
      "Vannak Heng cannot change data of Regional Branches.",
    );
    await expect(api.incidentsApi.create({ ...inc, id: "INC-NEW" })).rejects.toMatchObject(refused);
    // Moving a Head Office row into Regional Branches is refused too.
    const own = of(before.incidents, "T-1");
    await expect(api.incidentsApi.update(own.id, { tenantId: "T-2" })).rejects.toMatchObject(
      refused,
    );
    expect(getDb()).toEqual(before);
  });

  it("checks the CI writes too", async () => {
    const { updateCis } = await import("./cis");
    hqAdmin();
    const ci = of(getDb().cis, "T-2");
    await expect(updateCis([ci.id], { name: "x" })).rejects.toMatchObject({ status: 403 });
    expect(getDb().cis.find((c) => c.id === ci.id)!.name).toBe(ci.name);
  });

  it("stops a user limited to some tenants from widening anyone's tenants, their own included", async () => {
    hqAdmin();
    await expect(api.usersApi.update("U-01", { allTenants: true })).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.usersApi.update("U-04", { tenantIds: ["T-2"] })).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.tenantsApi.update("T-2", { name: "x" })).rejects.toMatchObject({
      status: 403,
    });
    await api.usersApi.update("U-03", { team: "Still HQ" }); // inside their tenant: fine
    expect(getDb().users.find((u) => u.id === "U-03")!.team).toBe("Still HQ");
  });

  it("refuses linking a CI to another tenant's CI", async () => {
    const { addRelationship } = await import("./cis");
    hqAdmin();
    const before = getDb();
    const [a, b] = [of(before.cis, "T-1"), of(before.cis, "T-2")];
    await expect(addRelationship(a.id, b.id, "depends_on")).rejects.toThrow(
      "cannot change data of Regional Branches",
    );
    expect(getDb()).toEqual(before);
  });

  it("refuses saves from a user the data doesn't know", async () => {
    useSession.setState({ userId: "U-GONE" });
    const inc = getDb().incidents[0];
    await expect(api.incidentsApi.update(inc.id, { title: "x" })).rejects.toMatchObject({
      status: 401,
    });
  });

  it("keeps shared data for users of every tenant, but lets a limited user delete their own CIs", async () => {
    const { deleteCis } = await import("./cis");
    hqAdmin();
    const before = getDb();
    await expect(api.rolesApi.update("readonly", { description: "x" })).rejects.toThrow(
      "Sokha Chan cannot change shared data. Only users who work in every tenant can.",
    );
    await expect(api.apiKeysApi.remove(before.apiKeys[0].id)).rejects.toMatchObject({
      status: 403,
    });
    expect(getDb()).toEqual(before);
    // Deleting a Head Office CI also takes it off the vulnerabilities that list it.
    const ci = before.cis.find(
      (c) =>
        c.tenantId === "T-1" && before.vulnerabilities.some((v) => v.affectedCiIds.includes(c.id)),
    )!;
    await deleteCis([ci.id]);
    expect(getDb().cis.some((c) => c.id === ci.id)).toBe(false);
    expect(getDb().vulnerabilities.some((v) => v.affectedCiIds.includes(ci.id))).toBe(false);
  });

  it("lets only admins sync integrations", async () => {
    const { syncIntegration } = await import("./integrations");
    useSession.setState({ userId: "U-02" }); // CMDB Manager: every tenant, but no admin capability
    const before = getDb();
    await expect(syncIntegration(before.integrations[0])).rejects.toThrow(
      "The CMDB Manager role cannot sync integrations.",
    );
    expect(getDb()).toEqual(before);
  });

  it("refuses giving a row to someone outside its tenant, even for an admin", async () => {
    const inc = of(getDb().incidents, "T-1");
    await expect(api.incidentsApi.update(inc.id, { assigneeId: "U-09" })).rejects.toThrow(
      "That person does not work in this tenant, so it can't be given to them.",
    );
    await api.incidentsApi.update(inc.id, { assigneeId: "U-04" });
    expect(getDb().incidents.find((i) => i.id === inc.id)!.assigneeId).toBe("U-04");
  });
});

describe("people exports can name", () => {
  it("refuses a user whose name and email both look like formulas, and saves nothing", async () => {
    const before = getDb().users;
    const bad = { ...before[3], id: "U-NEW", name: "=1+1", email: "+1@x.io" };
    await expect(api.usersApi.create(bad)).rejects.toThrow(/must not start with/);
    expect(getDb().users).toEqual(before);
    await api.usersApi.create({ ...bad, name: "Plain Name" });
    expect(getDb().users.some((u) => u.id === "U-NEW")).toBe(true);
  });
});

describe("licenses follow CI ownership", () => {
  // U-03 is CI Owner, a role limited to its own CIs.
  const mine = () => getDb().cis.filter((c) => c.ownerId === "U-03" && c.tenantId === "T-1");
  const notMine = () => getDb().cis.find((c) => c.ownerId !== "U-03" && c.tenantId === "T-1")!;
  const license = (ciIds: string[]) => ({
    ...getDb().licenses[0],
    id: "LIC-NEW",
    ciIds,
    tenantId: "T-1",
  });

  beforeEach(() => useSession.setState({ userId: "U-03" }));

  it("lets CI Owner add, change and delete a license of its own CIs", async () => {
    const [a, b] = mine();
    await api.licensesApi.create(license([a.id]));
    await api.licensesApi.update("LIC-NEW", { ciIds: [a.id, b.id], seatsUsed: 3 });
    expect(getDb().licenses.find((l) => l.id === "LIC-NEW")).toMatchObject({ seatsUsed: 3 });
    await api.licensesApi.remove("LIC-NEW");
    expect(getDb().licenses.some((l) => l.id === "LIC-NEW")).toBe(false);
  });

  it("refuses a license that covers someone else's CI, or no CI, and saves nothing", async () => {
    const before = getDb().licenses;
    await expect(api.licensesApi.create(license([mine()[0].id, notMine().id]))).rejects.toThrow(
      /CIs you own/,
    );
    await expect(api.licensesApi.create(license([]))).rejects.toThrow(/CIs you own/);
    expect(getDb().licenses).toEqual(before);
  });

  it("refuses changing or deleting a license of others' CIs, or handing one over", async () => {
    useSession.setState({ userId: "U-02" });
    await api.licensesApi.create(license([notMine().id]));
    useSession.setState({ userId: "U-03" });
    await expect(api.licensesApi.update("LIC-NEW", { seatsUsed: 9 })).rejects.toThrow(
      /CIs you own/,
    );
    await expect(api.licensesApi.remove("LIC-NEW")).rejects.toThrow(/CIs you own/);
    // Its own license can't be pointed at someone else's CI either.
    useSession.setState({ userId: "U-02" });
    await api.licensesApi.update("LIC-NEW", { ciIds: [mine()[0].id] });
    useSession.setState({ userId: "U-03" });
    await expect(api.licensesApi.update("LIC-NEW", { ciIds: [notMine().id] })).rejects.toThrow(
      /CIs you own/,
    );
    expect(getDb().licenses.find((l) => l.id === "LIC-NEW")!.ciIds).toEqual([mine()[0].id]);
  });

  it("checks a new row that reuses an existing license's id", async () => {
    const other = getDb().licenses[0];
    const before = getDb().licenses;
    await expect(api.licensesApi.create({ ...other, ciIds: [notMine().id] })).rejects.toThrow(
      /CIs you own/,
    );
    await expect(
      api.licensesApi.replaceAll([...before, { ...other, ciIds: [notMine().id] }]),
    ).rejects.toThrow(/CIs you own/);
    expect(getDb().licenses).toEqual(before);
  });

  it("leaves roles not limited to their own CIs as they were", async () => {
    useSession.setState({ userId: "U-02" });
    await api.licensesApi.create(license([]));
    expect(getDb().licenses.some((l) => l.id === "LIC-NEW")).toBe(true);
  });
});

describe("generic saves write audit entries", () => {
  const newEvents = (n0: number) => getDb().audit.slice(0, getDb().audit.length - n0);

  it("records an incident update by the signed-in user, in the incident's tenant", async () => {
    useSession.setState({ userId: "U-04" }); // Helpdesk, Head Office
    const inc = getDb().incidents.find((i) => i.tenantId === "T-1" && i.status !== "Resolved")!;
    const n0 = getDb().audit.length;
    await api.incidentsApi.update(inc.id, { status: "Resolved" });
    expect(newEvents(n0)).toEqual([
      expect.objectContaining({
        subject: "incident",
        subjectId: inc.id,
        subjectName: inc.title,
        action: "update",
        field: "status",
        oldValue: inc.status,
        newValue: "Resolved",
        userId: "U-04",
        tenantId: "T-1",
      }),
    ]);
  });

  it("lets an admin of one tenant change a user of that tenant, and records it there", async () => {
    useDb.setState((s) => ({
      db: {
        ...s.db,
        users: s.db.users.map((u) =>
          u.id === "U-01" ? { ...u, allTenants: false, tenantIds: ["T-1"] } : u,
        ),
      },
    }));
    const n0 = getDb().audit.length;
    await api.usersApi.update("U-04", { team: "Service desk" });
    expect(newEvents(n0)).toEqual([
      expect.objectContaining({ subject: "user", field: "team", tenantId: "T-1" }),
    ]);
  });

  it("keeps secrets out of the trail", async () => {
    const key = getDb().apiKeys[0];
    const n0 = getDb().audit.length;
    await api.apiKeysApi.update(key.id, { token: "cmdb_demo_rotated" });
    const [e] = newEvents(n0);
    expect(e).toMatchObject({ subject: "apiKey", field: "token", oldValue: "(hidden)" });
    expect(JSON.stringify(getDb().audit)).not.toContain(key.token);
    expect(JSON.stringify(getDb().audit)).not.toContain("cmdb_demo_rotated");
  });

  it("records nothing for refused writes, or for personal notifications and saved views", async () => {
    const n0 = getDb().audit.length;
    useSession.setState({ userId: "U-06" }); // Read-only
    await expect(api.policiesApi.update(getDb().policies[0].id, { title: "x" })).rejects.toThrow();
    await api.notificationsApi.update(
      getDb().notifications.find((n) => n.tenantId === undefined || n.tenantId === "T-1")!.id,
      { read: true },
    );
    expect(getDb().audit.length).toBe(n0);
  });
});
