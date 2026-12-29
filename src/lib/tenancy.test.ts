import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import {
  ALL_TENANTS,
  SHARED_DATA,
  canUseTenant,
  defaultTenant,
  effectiveTenant,
  inScope,
  personOutside,
  sharesTenant,
  tenantOutside,
  visibleTenants,
} from "./tenancy";

const everyTenant = { allTenants: true, tenantIds: [] };
const hq = { allTenants: false, tenantIds: ["T-1"] };
const db = createSeed();

describe("tenant view", () => {
  it("an empty list means every tenant", () => {
    expect(canUseTenant(everyTenant, "T-2")).toBe(true);
    expect(canUseTenant(hq, "T-1")).toBe(true);
    expect(canUseTenant(hq, "T-2")).toBe(false);
    expect(canUseTenant(hq, undefined)).toBe(true); // shared rows
  });

  it("falls back to all of the user's tenants when the header picks one they can't use", () => {
    expect(effectiveTenant(hq, "T-2")).toBe(ALL_TENANTS);
    expect(effectiveTenant(hq, "T-1")).toBe("T-1");
    expect(effectiveTenant(everyTenant, "T-2")).toBe("T-2");
  });

  it("'All tenants' shows only the user's own tenants", () => {
    expect(inScope(hq, ALL_TENANTS, "T-2")).toBe(false);
    expect(inScope(hq, "T-2", "T-2")).toBe(false);
    expect(inScope(hq, ALL_TENANTS, "T-1")).toBe(true);
    expect(inScope(everyTenant, ALL_TENANTS, "T-2")).toBe(true);
    expect(inScope(everyTenant, "T-1", "T-2")).toBe(false);
  });

  it("offers and defaults to the user's own active tenants", () => {
    expect(visibleTenants(hq, db.tenants).map((t) => t.id)).toEqual(["T-1"]);
    expect(visibleTenants(everyTenant, db.tenants).map((t) => t.id)).toEqual(["T-1", "T-2"]);
    expect(defaultTenant({ allTenants: false, tenantIds: ["T-2"] }, ALL_TENANTS, db.tenants)).toBe(
      "T-2",
    );
    expect(defaultTenant(everyTenant, "T-2", db.tenants)).toBe("T-2");
    expect(defaultTenant(everyTenant, ALL_TENANTS, db.tenants)).toBe("T-1");
  });
});

describe("tenantOutside", () => {
  const t2 = db.cis.find((c) => c.tenantId === "T-2")!;
  const t1 = db.cis.find((c) => c.tenantId === "T-1")!;
  const edit = (id: string, name: string) => ({
    cis: db.cis.map((c) => (c.id === id ? { ...c, name } : c)),
  });

  it("allows anything for a user of every tenant", () => {
    expect(tenantOutside(everyTenant, db, edit(t2.id, "x"))).toBeNull();
  });

  it("allows changes inside the user's tenants", () => {
    expect(tenantOutside(hq, db, edit(t1.id, "x"))).toBeNull();
  });

  it("refuses changing, adding, removing or moving a row of another tenant", () => {
    expect(tenantOutside(hq, db, edit(t2.id, "x"))).toBe("T-2");
    expect(
      tenantOutside(hq, db, { cis: [{ ...t1, id: "CI-NEW", tenantId: "T-2" }, ...db.cis] }),
    ).toBe("T-2");
    expect(tenantOutside(hq, db, { cis: db.cis.filter((c) => c.id !== t2.id) })).toBe("T-2");
    expect(
      tenantOutside(hq, db, {
        cis: db.cis.map((c) => (c.id === t1.id ? { ...c, tenantId: "T-2" } : c)),
      }),
    ).toBe("T-2");
    expect(
      tenantOutside({ allTenants: false, tenantIds: ["T-2"] }, db, {
        cis: db.cis.map((c) => (c.id === t1.id ? { ...c, tenantId: "T-2" } : c)),
      }),
    ).toBe("T-1"); // moving a row out of a tenant changes that tenant too
  });

  it("ignores copies of rows the write leaves alone", () => {
    expect(tenantOutside(hq, db, { cis: db.cis.map((c) => ({ ...c })) })).toBeNull();
  });

  it("checks tenant rows by their own id, and users by the tenants they grant", () => {
    const tenants = db.tenants.map((t) => (t.id === "T-2" ? { ...t, name: "x" } : t));
    expect(tenantOutside(hq, db, { tenants })).toBe("T-2");
    const helpdesk = db.users.find((u) => u.id === "U-04")!; // Head Office
    const give = (tenantIds: string[], allTenants = false) => ({
      users: db.users.map((u) => (u.id === helpdesk.id ? { ...u, tenantIds, allTenants } : u)),
    });
    expect(tenantOutside(hq, db, give(["T-1"]))).toBeNull();
    expect(tenantOutside(hq, db, give(["T-2"]))).toBe("T-2");
    expect(tenantOutside(hq, db, give([], true))).toBe(ALL_TENANTS);
    // An empty list is no tenants, not every tenant.
    expect(tenantOutside(hq, db, give([]))).toBeNull();
    // A user who works in every tenant can't be changed by someone limited to some.
    const admin = db.users.find((u) => u.id === "U-01")!;
    expect(
      tenantOutside(hq, db, {
        users: db.users.map((u) => (u.id === admin.id ? { ...u, active: false } : u)),
      }),
    ).toBe(ALL_TENANTS);
  });

  it("refuses a row that loses its tenant, which would show it in every tenant", () => {
    const own = db.incidents.find((i) => i.tenantId === "T-1")!;
    const { tenantId: _gone, ...noTenant } = own;
    void _gone;
    expect(
      tenantOutside(hq, db, {
        incidents: db.incidents.map((i) => (i.id === own.id ? noTenant : i)),
      } as never),
    ).toBe(ALL_TENANTS);
  });

  it("refuses a row of the user's tenant that points at another tenant's CI", () => {
    const own = db.incidents.find((i) => i.tenantId === "T-1")!;
    const linked = (ciIds: string[]) => ({
      incidents: db.incidents.map((i) => (i.id === own.id ? { ...i, ciIds } : i)),
    });
    expect(tenantOutside(hq, db, linked([t1.id, t2.id]))).toBe("T-2");
    expect(tenantOutside(hq, db, linked([t1.id]))).toBeNull();
    const rel = {
      id: "REL-NEW",
      sourceId: t1.id,
      targetId: t2.id,
      type: "depends_on",
      tenantId: "T-1",
    };
    expect(tenantOutside(hq, db, { relationships: [rel, ...db.relationships] } as never)).toBe(
      "T-2",
    );
  });

  describe("shared data", () => {
    const vuln = db.vulnerabilities.find((v) => v.affectedCiIds.length)!;
    const vulns = (affectedCiIds: string[]) => ({
      vulnerabilities: db.vulnerabilities.map((v) =>
        v.id === vuln.id ? { ...v, affectedCiIds } : v,
      ),
    });

    it("is for users of every tenant only", () => {
      const roles = db.roles.map((r, i) => (i === 0 ? { ...r, description: "x" } : r));
      expect(tenantOutside(everyTenant, db, { roles })).toBeNull();
      expect(tenantOutside(hq, db, { roles })).toBe(SHARED_DATA);
      expect(tenantOutside(hq, db, { apiKeys: db.apiKeys.slice(1) })).toBe(SHARED_DATA); // removing
      expect(
        tenantOutside(hq, db, {
          workflows: [{ ...db.workflows[0], id: "WF-NEW" }, ...db.workflows],
        }),
      ).toBe(SHARED_DATA); // adding
    });

    it("may lose or regain CIs of the user's own tenants, as when they delete or restore one", () => {
      const own = vuln.affectedCiIds.concat(t1.id);
      expect(tenantOutside(hq, db, vulns(own))).toBeNull();
      expect(tenantOutside(hq, db, vulns([...vuln.affectedCiIds, t2.id]))).toBe(SHARED_DATA);
      expect(
        tenantOutside(hq, db, {
          ...vulns(own),
          vulnerabilities: vulns(own).vulnerabilities.map((v) =>
            v.id === vuln.id ? { ...v, title: "x" } : v,
          ),
        }),
      ).toBe(SHARED_DATA);
    });

    it("refuses reordering or duplicating shared rows", () => {
      const [first, second, ...rest] = db.precedence;
      expect(tenantOutside(hq, db, { precedence: [second, first, ...rest] })).toBe(SHARED_DATA);
      expect(tenantOutside(hq, db, { roles: [...db.roles, db.roles[0]] })).toBe(SHARED_DATA);
    });

    it("refuses odd CI lists, and any change to other tenants' CIs on them", () => {
      expect(tenantOutside(hq, db, vulns([...vuln.affectedCiIds, t1.id, t1.id]))).toBe(SHARED_DATA);
      expect(tenantOutside(hq, db, vulns(null as never))).toBe(SHARED_DATA);
      const two = db.cis
        .filter((c) => c.tenantId === "T-2")
        .slice(0, 2)
        .map((c) => c.id);
      const base = { ...db, vulnerabilities: vulns(two).vulnerabilities };
      expect(
        tenantOutside(hq, base, {
          vulnerabilities: base.vulnerabilities.map((v) =>
            v.id === vuln.id ? { ...v, affectedCiIds: [...two].reverse() } : v,
          ),
        }),
      ).toBe(SHARED_DATA);
    });

    it("keeps notifications to their tenant; ones without a tenant are for everyone", () => {
      const mark = (pick: (t: string | undefined) => boolean) => ({
        notifications: db.notifications.map((n) => (pick(n.tenantId) ? { ...n, read: true } : n)),
      });
      expect(
        tenantOutside(
          hq,
          db,
          mark((t) => t === undefined || t === "T-1"),
        ),
      ).toBeNull();
      expect(
        tenantOutside(
          hq,
          db,
          mark(() => true),
        ),
      ).toBe("T-2");
    });
  });
});

describe("people and tenants", () => {
  const user = (id: string) => db.users.find((u) => u.id === id)!;

  it("shows people who share a tenant; people of every tenant share one with everybody", () => {
    expect(sharesTenant(user("U-04"), user("U-03"))).toBe(true); // both Head Office
    expect(sharesTenant(user("U-04"), user("U-09"))).toBe(false); // Head Office / Regional Branches
    expect(sharesTenant(user("U-04"), user("U-01"))).toBe(true);
    expect(sharesTenant(user("U-01"), user("U-09"))).toBe(true);
  });

  it("gives seed rows only to people who work in their tenant", () => {
    const rows = [...db.cis, ...db.incidents, ...db.problems, ...db.services];
    const strays = rows.filter((row) =>
      (["ownerId", "assigneeId"] as const).some((field) => {
        const id = (row as unknown as Record<string, unknown>)[field];
        return typeof id === "string" && !canUseTenant(user(id), row.tenantId);
      }),
    );
    expect(strays.map((r) => r.id)).toEqual([]);
    const strayNotes = db.incidents.filter((i) =>
      i.comments.some((c) => !canUseTenant(user(c.userId), i.tenantId)),
    );
    expect(strayNotes.map((i) => i.id)).toEqual([]);
  });

  it("refuses giving a row to someone outside its tenant, but leaves existing ones alone", () => {
    const inc = db.incidents.find((i) => i.tenantId === "T-1")!;
    const assign = (assigneeId: string, title = inc.title) => ({
      incidents: db.incidents.map((i) => (i.id === inc.id ? { ...i, assigneeId, title } : i)),
    });
    expect(personOutside(db, assign("U-09"))).toBe(true);
    expect(personOutside(db, assign("U-03"))).toBe(false);
    expect(personOutside(db, assign("U-02"))).toBe(false); // every tenant
    // An old row pointing elsewhere can still be edited without touching that field.
    const odd = { ...db, incidents: assign("U-09").incidents };
    expect(
      personOutside(odd, {
        incidents: odd.incidents.map((i) => (i.id === inc.id ? { ...i, title: "x" } : i)),
      }),
    ).toBe(false);
  });

  it("checks a row in full when it moves tenant, and refuses ids that are no one", () => {
    const inc = db.incidents.find((i) => i.tenantId === "T-1" && i.assigneeId === "U-04")!;
    const change = (patch: object) => ({
      incidents: db.incidents.map((i) => (i.id === inc.id ? { ...i, ...patch } : i)),
    });
    expect(personOutside(db, change({ tenantId: "T-2" }))).toBe(true); // U-04 is Head Office only
    expect(personOutside(db, change({ assigneeId: "U-NOBODY" }))).toBe(true);
    // A new row reusing an id is checked against its own tenant, not the old row.
    expect(
      personOutside(db, {
        incidents: [{ ...inc, tenantId: "T-2" }, ...db.incidents.filter((i) => i.id !== inc.id)],
      }),
    ).toBe(true);
  });

  it("covers reporters, requesters and approvers too", () => {
    const ch = db.changes.find((c) => c.tenantId === "T-1")!;
    const set = (patch: object) => ({
      changes: db.changes.map((c) => (c.id === ch.id ? { ...c, ...patch } : c)),
    });
    expect(personOutside(db, set({ approverId: "U-09" }))).toBe(true);
    expect(personOutside(db, set({ requesterId: "U-09" }))).toBe(true);
    expect(personOutside(db, set({ approverId: "U-02" }))).toBe(false);
  });

  it("refuses notes from people outside the row's tenant, but not old ones", () => {
    const inc = db.incidents.find((i) => i.tenantId === "T-1")!;
    const note = (userId: string) => ({
      incidents: db.incidents.map((i) =>
        i.id === inc.id
          ? { ...i, comments: [...i.comments, { id: "C-NEW", userId, text: "x", timestamp: "" }] }
          : i,
      ),
    });
    expect(personOutside(db, note("U-09"))).toBe(true);
    expect(personOutside(db, note("U-04"))).toBe(false);
  });
});

describe("empty and paused tenants", () => {
  it("treats an empty tenant as outside the user's tenants", () => {
    const own = db.incidents.find((i) => i.tenantId === "T-1")!;
    expect(
      tenantOutside(hq, db, {
        incidents: db.incidents.map((i) => (i.id === own.id ? { ...i, tenantId: "" } : i)),
      }),
    ).toBe(ALL_TENANTS);
  });

  it("gives a limited user whose tenants are all paused no tenant for new rows", () => {
    const paused = db.tenants.map((t) => (t.id === "T-1" ? { ...t, active: false } : t));
    expect(defaultTenant(hq, ALL_TENANTS, paused)).toBe("");
    expect(defaultTenant(everyTenant, ALL_TENANTS, paused)).toBe("T-2");
  });

  it("never reads an empty tenant id as allowed, in a user's tenants or a CI link", () => {
    const helpdesk = db.users.find((u) => u.id === "U-04")!;
    expect(
      tenantOutside(hq, db, {
        users: db.users.map((u) => (u.id === helpdesk.id ? { ...u, tenantIds: ["", "T-2"] } : u)),
      }),
    ).not.toBeNull();
    const t1 = db.cis.find((c) => c.tenantId === "T-1")!;
    const t2 = db.cis.find((c) => c.tenantId === "T-2")!;
    const odd = { ...db, cis: db.cis.map((c) => (c.id === t1.id ? { ...c, tenantId: "" } : c)) };
    const rel = {
      id: "REL-X",
      sourceId: t1.id,
      targetId: t2.id,
      type: "depends_on",
      tenantId: "T-1",
    };
    expect(
      tenantOutside(hq, odd, { relationships: [rel, ...odd.relationships] } as never),
    ).not.toBeNull();
  });

  it("checks a note again when its id is reused or its author changes", () => {
    const inc = db.incidents.find((i) => i.tenantId === "T-1" && i.comments.length)!;
    const [first, ...rest] = inc.comments;
    const swap = {
      incidents: db.incidents.map((i) =>
        i.id === inc.id ? { ...i, comments: [{ ...first, userId: "U-09" }, ...rest] } : i,
      ),
    };
    expect(personOutside(db, swap)).toBe(true);
  });

  it("seeds notifications with the tenant of what they are about", () => {
    for (const n of db.notifications) {
      const ticket = n.href.match(/^\/(incidents|changes)\?id=(.+)$/);
      if (ticket) {
        const rows: { id: string; tenantId: string }[] = db[ticket[1] as "incidents" | "changes"];
        expect(n.tenantId, n.id).toBe(rows.find((x) => x.id === ticket[2])!.tenantId);
      }
    }
    expect(db.notifications.find((n) => n.href === "/licenses")!.tenantId).toBe(
      db.licenses[0].tenantId,
    );
    expect(db.notifications.find((n) => n.href === "/backup")!.tenantId).toBeUndefined();
  });

  it("gives a user whose tenant list is empty no tenants, never every tenant", () => {
    const none = { allTenants: false, tenantIds: [] };
    expect(canUseTenant(none, "T-1")).toBe(false);
    expect(canUseTenant(none, "T-2")).toBe(false);
    expect(canUseTenant(none, undefined)).toBe(true); // shared rows, as for everyone
    expect(sharesTenant(none, hq)).toBe(false);
    expect(sharesTenant(everyTenant, none)).toBe(true);
    // Taking a user's last tenant away is allowed to someone of that tenant and leaves them without one.
    const helpdesk = db.users.find((u) => u.id === "U-04")!; // Head Office
    const users = db.users.map((u) => (u.id === helpdesk.id ? { ...u, tenantIds: [] } : u));
    expect(tenantOutside(hq, db, { users })).toBeNull();
  });

  it("seeds the flag only for every-tenant roles, with an empty list", () => {
    for (const u of db.users) {
      expect(u.allTenants, u.id).toBe(["admin", "manager", "auditor"].includes(u.roleId));
      if (u.allTenants) expect(u.tenantIds, u.id).toEqual([]);
      else expect(u.tenantIds.length, u.id).toBe(1);
    }
  });
});
