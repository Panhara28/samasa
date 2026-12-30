import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CI, CrudPermission, Database, Role } from "@/types";
import { auditRow } from "./cis";
import { ApiError, getDb, mutate, onWritesUndone, resource } from "./client";
import { syncIntegration } from "./integrations";

const NOW = new Date("2026-06-15T12:00:00Z");

/** The simulated network failure. A permission refusal (403) is also an ApiError, so check the status. */
const NETWORK_ERROR = { name: "ApiError", status: 503 };

/** The simulated network fails when Math.random() is under 0.25 and errors are switched on. */
const network = {
  fail: () => vi.spyOn(Math, "random").mockReturnValue(0),
  succeed: () => vi.spyOn(Math, "random").mockReturnValue(0.99),
};

beforeEach(() => {
  useDb.setState({ db: createSeed(NOW) });
  useSession.setState({ latency: false, simulateErrors: true, userId: "U-01" });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const users = () => resource("users");
const user = (id: string) => getDb().users.find((u) => u.id === id);

describe("mutate", () => {
  it("keeps the change when the round trip succeeds", async () => {
    network.succeed();
    await users().update("U-02", { team: "Renamed" });
    expect(user("U-02")?.team).toBe("Renamed");
  });

  it("applies the change before the round trip finishes (optimistic)", async () => {
    vi.useFakeTimers();
    network.succeed();
    useSession.setState({ latency: true });
    const pending = users().update("U-02", { team: "Renamed" });
    expect(user("U-02")?.team).toBe("Renamed");
    await vi.runAllTimersAsync();
    await pending;
    expect(user("U-02")?.team).toBe("Renamed");
  });

  it("rolls the change back and rethrows when the round trip fails", async () => {
    const before = user("U-02");
    network.fail();
    const error = await users()
      .update("U-02", { team: "Renamed" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(503);
    expect(user("U-02")).toBe(before);
  });

  it("rolls back a create by removing the new row", async () => {
    const count = getDb().users.length;
    network.fail();
    await expect(users().create({ ...user("U-02")!, id: "U-NEW" })).rejects.toMatchObject(
      NETWORK_ERROR,
    );
    expect(user("U-NEW")).toBeUndefined();
    expect(getDb().users).toHaveLength(count);
  });

  it("rolls back a delete by putting the row back", async () => {
    const gone = user("U-02");
    network.fail();
    await expect(users().remove("U-02")).rejects.toMatchObject(NETWORK_ERROR);
    expect(user("U-02")).toBe(gone);
  });

  it("rolls back every collection the write touched", async () => {
    const before = getDb();
    network.fail();
    await expect(
      mutate((db) => ({
        users: db.users.map((u) => (u.id === "U-02" ? { ...u, team: "X" } : u)),
        roles: db.roles.slice(1),
      })),
    ).rejects.toMatchObject(NETWORK_ERROR);
    expect(user("U-02")).toBe(before.users.find((u) => u.id === "U-02"));
    expect(new Set(getDb().roles.map((r) => r.id))).toEqual(new Set(before.roles.map((r) => r.id)));
  });

  it("leaves collections the write didn't touch alone", async () => {
    const roles = getDb().roles;
    network.fail();
    await expect(users().update("U-02", { team: "X" })).rejects.toMatchObject(NETWORK_ERROR);
    expect(getDb().roles).toBe(roles);
  });
});

describe("rollback with concurrent writes", () => {
  /**
   * Start a write that will fail, and run `meanwhile` before it rolls back. The rollback waits for
   * the round trip, so a change made right after the write starts lands while it is pending.
   */
  async function failingWrite(write: () => Promise<void>, meanwhile: () => void) {
    network.fail();
    const pending = write().catch((e: unknown) => e);
    meanwhile();
    return pending;
  }

  /** Change a row directly, as another write that already succeeded would. */
  const edit = (id: string, team: string) =>
    useDb.setState((s) => ({
      db: { ...s.db, users: s.db.users.map((u) => (u.id === id ? { ...u, team } : u)) },
    }));

  it("keeps another row edited while the failing write was pending", async () => {
    const error = await failingWrite(
      () => users().update("U-02", { team: "Failed" }),
      () => edit("U-03", "Concurrent"),
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(user("U-02")?.team).not.toBe("Failed");
    expect(user("U-03")?.team).toBe("Concurrent");
  });

  it("keeps a row created while the failing write was pending", async () => {
    await failingWrite(
      () => users().update("U-02", { team: "Failed" }),
      () =>
        useDb.setState((s) => ({
          db: { ...s.db, users: [{ ...s.db.users[1], id: "U-OTHER" }, ...s.db.users] },
        })),
    );
    expect(user("U-OTHER")).toBeDefined();
    expect(user("U-02")?.team).not.toBe("Failed");
  });

  it("keeps a row deleted while the failing write was pending deleted", async () => {
    await failingWrite(
      () => users().update("U-02", { team: "Failed" }),
      () =>
        useDb.setState((s) => ({
          db: { ...s.db, users: s.db.users.filter((u) => u.id !== "U-04") },
        })),
    );
    expect(user("U-04")).toBeUndefined();
  });

  it("puts back a row the failing write deleted, next to other rows edited meanwhile", async () => {
    const original = user("U-02")!;
    await failingWrite(
      () => users().remove("U-02"),
      () => edit("U-03", "Concurrent"),
    );
    expect(getDb().users.filter((u) => u.id === "U-02")).toEqual([original]);
    expect(user("U-03")?.team).toBe("Concurrent");
  });

  it("puts back a row the failing write deleted once, even if it reappeared meanwhile", async () => {
    const original = user("U-02")!;
    await failingWrite(
      () => users().remove("U-02"),
      () =>
        useDb.setState((s) => ({
          db: { ...s.db, users: [{ ...original, team: "Recreated" }, ...s.db.users] },
        })),
    );
    expect(getDb().users.filter((u) => u.id === "U-02")).toEqual([original]);
  });
});

describe("createCis / deleteCis", () => {
  it("rolls back created CIs and their audit rows together", async () => {
    const { createCis } = await import("./cis");
    const before: Pick<Database, "cis" | "audit"> = getDb();
    const ci = before.cis[0];
    network.fail();
    await expect(
      createCis([
        {
          name: "rollback-test",
          typeId: ci.typeId,
          status: "Active",
          environment: ci.environment,
          ownerId: ci.ownerId,
          location: ci.location,
          ipAddress: "",
          lifecycleStage: ci.lifecycleStage,
          source: ci.source,
          purchaseDate: null,
          warrantyExpiry: null,
          tags: [],
          attributes: {},
          tenantId: ci.tenantId,
        },
      ]),
    ).rejects.toMatchObject(NETWORK_ERROR);
    expect(getDb().cis.some((c) => c.name === "rollback-test")).toBe(false);
    expect(getDb().cis).toHaveLength(before.cis.length);
    expect(getDb().audit).toHaveLength(before.audit.length);
  });

  it("rolls back a delete with its relationships", async () => {
    const { deleteCis } = await import("./cis");
    const rel = getDb().relationships[0];
    const before = getDb();
    network.fail();
    await expect(deleteCis([rel.sourceId])).rejects.toMatchObject(NETWORK_ERROR);
    expect(getDb().cis.some((c) => c.id === rel.sourceId)).toBe(true);
    expect(getDb().relationships).toHaveLength(before.relationships.length);
    expect(getDb().relationships.some((r) => r.id === rel.id)).toBe(true);
    expect(getDb().audit).toHaveLength(before.audit.length);
  });
});

describe("rollback when writes overlap (replay)", () => {
  /**
   * Start writes one after another, each before the previous one settles, as fast clicks would. Each
   * entry says whether its round trip fails. Resolves to what each write threw, or undefined.
   */
  function overlapping(...steps: [fails: boolean, write: () => Promise<void>][]) {
    const random = vi.spyOn(Math, "random");
    for (const [fails] of steps) random.mockReturnValueOnce(fails ? 0 : 0.99);
    const pending = steps.map(([, write]) => write().catch((e: unknown) => e));
    return Promise.all(pending);
  }

  const setPermission = (page: string, changes: Partial<CrudPermission>) =>
    mutate((db) => ({
      roles: db.roles.map((r) =>
        r.id === "owner"
          ? {
              ...r,
              permissions: { ...r.permissions, [page]: { ...r.permissions[page], ...changes } },
            }
          : r,
      ),
    }));
  const owner = () => getDb().roles.find((r) => r.id === "owner")!;

  it("keeps the health a Monitoring sync showed when an earlier write fails", async () => {
    const monitor = getDb().integrations.find((x) => x.group === "Monitoring")!;
    const healthBefore = getDb().cis.map((c) => c.health);
    // The first round trip fails; after that, a seeded sequence feeds the sync's random rolls.
    let seed = 7;
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const failed = mutate((db) => ({
      users: db.users.map((u) => (u.id === "U-01" ? { ...u, team: "Doomed" } : u)),
    })).catch((e: unknown) => e);
    useSession.setState({ simulateErrors: false }); // the sync itself succeeds
    const synced = syncIntegration(monitor);
    const shown = getDb().cis.map((c) => c.health);
    expect(shown).not.toEqual(healthBefore); // the sync did change some CIs

    expect(await failed).toMatchObject(NETWORK_ERROR);
    await synced;
    expect(getDb().users.find((u) => u.id === "U-01")!.team).not.toBe("Doomed");
    expect(getDb().cis.map((c) => c.health)).toEqual(shown); // replayed with the same rolls
  });

  it("drops a failed permission grant but keeps a revoke made while it was pending", async () => {
    const [a, b] = Object.keys(owner().permissions);
    const before = owner().permissions;
    const [grant, revoke] = await overlapping(
      [true, () => setPermission(a, { delete: true })],
      [false, () => setPermission(b, { view: false })],
    );
    expect(grant).toMatchObject(NETWORK_ERROR);
    expect(revoke).toBeUndefined();
    expect(owner().permissions[a]).toEqual(before[a]);
    expect(owner().permissions[b]).toEqual({ ...before[b], view: false });
  });

  it("drops a later write that a value rule refuses once the failed write is gone", async () => {
    // An old row whose name and email both look like formulas. A fixes the name and fails; B then
    // set a formula-like email, which was fine only because of A.
    useDb.setState((s) => ({
      db: {
        ...s.db,
        users: s.db.users.map((u) => (u.id === "U-02" ? { ...u, name: "=x", email: "@x.io" } : u)),
      },
    }));
    const [fix, email] = await overlapping(
      [true, () => users().update("U-02", { name: "Fixed" })],
      [false, () => users().update("U-02", { email: "+x@x.io" })],
    );
    expect(fix).toMatchObject(NETWORK_ERROR);
    expect(email).toMatchObject({ name: "ApiError", status: 422 }); // still waiting, so it is refused itself
    expect(user("U-02")).toMatchObject({ name: "=x", email: "@x.io" });
  });

  it("keeps the later write's value when both change the same field", async () => {
    await overlapping(
      [true, () => users().update("U-02", { team: "Failed" })],
      [false, () => users().update("U-02", { team: "Later" })],
    );
    expect(user("U-02")?.team).toBe("Later");
  });

  it("undoes only the failed field when the later write changed another one", async () => {
    const original = user("U-02")!;
    await overlapping(
      [true, () => users().update("U-02", { team: "Failed" })],
      [false, () => users().update("U-02", { name: "Renamed" })],
    );
    expect(user("U-02")).toEqual({ ...original, name: "Renamed" });
  });

  it("leaves nothing of either write when both fail", async () => {
    const roles = getDb().roles;
    const [a, b] = Object.keys(owner().permissions);
    await overlapping(
      [true, () => setPermission(a, { delete: true })],
      [true, () => setPermission(b, { view: false })],
    );
    expect(getDb().roles).toEqual(roles);
  });

  it("works when the later write fails and the earlier one succeeds", async () => {
    const [a, b] = Object.keys(owner().permissions);
    const before = owner().permissions;
    await overlapping(
      [false, () => setPermission(a, { delete: false })],
      [true, () => setPermission(b, { create: true })],
    );
    expect(owner().permissions[a]).toEqual({ ...before[a], delete: false });
    expect(owner().permissions[b]).toEqual(before[b]);
  });

  it("removes a row the failed write created, and keeps one a later write created", async () => {
    const base = user("U-02")!;
    await overlapping(
      [true, () => users().create({ ...base, id: "U-FAILED" })],
      [false, () => users().create({ ...base, id: "U-LATER" })],
    );
    expect(user("U-FAILED")).toBeUndefined();
    expect(user("U-LATER")).toBeDefined();
  });

  it("keeps the ids and times a replayed write generated", async () => {
    const ci = getDb().cis[0];
    let id = "";
    let at = "";
    await overlapping(
      [true, () => users().update("U-02", { team: "Failed" })],
      [
        false,
        () =>
          mutate((db) => {
            const row = auditRow(ci, "update", "status", "a", "b");
            if (!id) [id, at] = [row.id, row.timestamp];
            return { audit: [row, ...db.audit] };
          }),
      ],
    );
    const row = getDb().audit.find((r) => r.id === id);
    expect(row, "the audit row keeps its id").toBeDefined();
    expect(row?.timestamp).toBe(at);
  });

  it("still undoes the failed write if a later write can't run again", async () => {
    let runs = 0;
    const [failed, later] = await overlapping(
      [true, () => users().update("U-02", { team: "Failed" })],
      [
        false,
        () =>
          mutate((db) => {
            if (++runs > 1) throw new Error("can't run twice");
            return { users: db.users.map((u) => (u.id === "U-03" ? { ...u, team: "Later" } : u)) };
          }),
      ],
    );
    expect(failed).toMatchObject(NETWORK_ERROR);
    expect(later).toBeUndefined();
    expect(user("U-02")?.team).not.toBe("Failed");
    expect(user("U-03")?.team).toBe("Later");
  });

  it("scores a created CI against the CI types the replay ends with", async () => {
    const { createCis } = await import("./cis");
    const ci = getDb().cis[0];
    const type = getDb().ciTypes.find((t) => t.id === ci.typeId)!;
    const input = { ...ci, name: "replay-score", ipAddress: "", attributes: {} };
    const expected = (await import("@/lib/domain")).completeness(input as CI, type);
    await overlapping(
      [
        true,
        () =>
          mutate((db) => ({
            ciTypes: db.ciTypes.map((t) =>
              t.id === type.id
                ? {
                    ...t,
                    attributes: [
                      ...t.attributes,
                      { key: "extra", label: "Extra", type: "text", required: true },
                    ],
                  }
                : t,
            ),
          })),
      ],
      [false, () => createCis([input]).then(() => undefined)],
    );
    const created = getDb().cis.find((c) => c.name === "replay-score");
    expect(created?.completenessScore).toBe(expected);
  });

  describe("permission checks run again on replay", () => {
    /**
     * Sign in as someone whose role is `roleId`, and give that role `changes` directly. The user may
     * use every tenant, so only the role decides.
     */
    function signInAs(roleId: string, changes: (r: Role) => Partial<Role>) {
      const u = getDb().users.find((x) => x.roleId === roleId && x.active)!;
      useSession.setState({ userId: u.id });
      useDb.setState((s) => ({
        db: {
          ...s.db,
          users: s.db.users.map((x) =>
            x.id === u.id ? { ...x, allTenants: true, tenantIds: [] } : x,
          ),
          roles: s.db.roles.map((r) => (r.id === roleId ? { ...r, ...changes(r) } : r)),
        },
      }));
      return u;
    }
    const grant = (roleId: string, changes: (r: Role) => Partial<Role>) =>
      mutate((db) => ({
        roles: db.roles.map((r) => (r.id === roleId ? { ...r, ...changes(r) } : r)),
      }));

    it("drops a delete that only a failed permission grant allowed", async () => {
      const { deleteCis } = await import("./cis");
      const ci = getDb().cis[0];
      const deny = (r: Role) => ({
        ownOnly: false,
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: false },
        },
      });
      const allow = (r: Role) => ({
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: true },
        },
      });
      signInAs("readonly", deny);
      await expect(deleteCis([ci.id])).rejects.toMatchObject({ status: 403 });
      const [granted, deleted] = await overlapping(
        [true, () => grant("readonly", allow)],
        [false, () => deleteCis([ci.id]).then(() => undefined)],
      );
      expect(granted).toMatchObject(NETWORK_ERROR);
      // It was still waiting for the server, so the page hears the real reason, not success.
      expect(deleted).toMatchObject({ status: 403 });
      expect(getDb().cis.some((c) => c.id === ci.id)).toBe(true);
      expect(
        getDb().audit.some(
          (a) => a.subject === "ci" && a.subjectId === ci.id && a.action === "delete",
        ),
      ).toBe(false);
    });

    it("drops a change approval that only a failed capability grant allowed", async () => {
      const { decideChange } = await import("./operations");
      const me = signInAs("helpdesk", (r) => ({
        capabilities: { ...r.capabilities, approve: false },
      }));
      // A pending change someone else asked for, so only the capability decides.
      const change = getDb().changes.find((c) => c.state === "Pending" && c.requesterId !== me.id)!;
      await overlapping(
        [
          true,
          () => grant("helpdesk", (r) => ({ capabilities: { ...r.capabilities, approve: true } })),
        ],
        [false, () => decideChange(change.id, "Rejected", "meanwhile")],
      );
      expect(getDb().changes.find((c) => c.id === change.id)).toEqual(change);
    });

    it("leaves the data alone when a dropped write's own round trip fails too", async () => {
      const { deleteCis } = await import("./cis");
      const ci = getDb().cis[0];
      const deny = (r: Role) => ({
        ownOnly: false,
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: false },
        },
      });
      const allow = (r: Role) => ({
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: true },
        },
      });
      signInAs("readonly", deny);
      const incident = getDb().incidents[0];
      const random = vi.spyOn(Math, "random");
      random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
      const grantP = grant("readonly", allow).catch((e: unknown) => e);
      const deleteP = deleteCis([ci.id]).catch((e: unknown) => e);
      // Another write, made while both wait, that must survive both failures.
      const editP = mutate((db) => ({
        incidents: db.incidents.map((x) => (x.id === incident.id ? { ...x, title: "Kept" } : x)),
      })).catch((e: unknown) => e);
      const [granted, deleted, edited] = await Promise.all([grantP, deleteP, editP]);
      expect(granted).toMatchObject(NETWORK_ERROR);
      expect(deleted).toMatchObject({ status: 403 });
      expect(edited).toBeUndefined();
      expect(getDb().incidents.find((x) => x.id === incident.id)?.title).toBe("Kept");
      expect(getDb().cis.some((c) => c.id === ci.id)).toBe(true);
    });

    it("doesn't report a refusal when the replay gave up and the write stayed", async () => {
      const { deleteCis } = await import("./cis");
      const ci = getDb().cis[0];
      const deny = (r: Role) => ({
        ownOnly: false,
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: false },
        },
      });
      const allow = (r: Role) => ({
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], delete: true },
        },
      });
      signInAs("readonly", deny);
      let runs = 0;
      const [granted, deleted] = await overlapping(
        [true, () => grant("readonly", allow)],
        [false, () => deleteCis([ci.id]).then(() => undefined)],
        [
          false,
          () =>
            mutate((db) => {
              if (++runs > 1) throw new Error("can't run twice");
              return { users: [...db.users] };
            }),
        ],
      );
      expect(granted).toMatchObject(NETWORK_ERROR);
      // The replay gave up and undid only the failed grant, by rows. The delete stayed in the data,
      // so it must report success, not a refusal.
      expect(getDb().cis.some((c) => c.id === ci.id)).toBe(false);
      expect(deleted).toBeUndefined();
    });

    describe("telling the page about a write undone after it succeeded", () => {
      const setup = () => {
        const ci = getDb().cis[0];
        const perm = (r: Role, del: boolean) => ({
          ownOnly: false,
          permissions: {
            ...r.permissions,
            [ci.typeId]: { ...r.permissions[ci.typeId], delete: del },
          },
        });
        signInAs("readonly", (r) => perm(r, false));
        return { ci, allow: (r: Role) => perm(r, true) };
      };

      /**
       * The grant waits long and fails, the delete waits short and succeeds, so the delete has
       * already reported success when the grant fails. Math.random() is read for each wait and then
       * for each failure roll, in the order they happen.
       */
      async function grantFailsAfterDelete(allow: (r: Role) => Partial<Role>, ciId: string) {
        const { deleteCis } = await import("./cis");
        vi.useFakeTimers();
        useSession.setState({ latency: true });
        vi.spyOn(Math, "random")
          .mockReturnValueOnce(0.99) // grant waits about 800 ms
          .mockReturnValueOnce(0) // delete waits 300 ms
          .mockReturnValueOnce(0.99) // delete: no failure
          .mockReturnValueOnce(0); // grant: fails
        const grantP = grant("readonly", allow).catch((e: unknown) => e);
        const deleteP = deleteCis([ciId]).catch((e: unknown) => e);
        await vi.runAllTimersAsync();
        return Promise.all([grantP, deleteP]);
      }

      it("reports it with the reason, and undoes it", async () => {
        const { ci, allow } = setup();
        const heard: ApiError[][] = [];
        const stop = onWritesUndone((reasons) => heard.push(reasons));
        const [granted, deleted] = await grantFailsAfterDelete(allow, ci.id);
        stop();
        expect(granted).toMatchObject(NETWORK_ERROR);
        expect(typeof deleted).toBe("function"); // it had succeeded: the caller got its Undo
        expect(getDb().cis.some((c) => c.id === ci.id)).toBe(true); // ...but it is undone now
        expect(heard).toHaveLength(1);
        expect(heard[0]).toEqual([expect.objectContaining({ status: 403 })]);
        expect(heard[0][0].message).toContain("cannot delete");
      });

      it("stays quiet for a dropped write that was still waiting (it rejects instead)", async () => {
        const { deleteCis } = await import("./cis");
        const { ci, allow } = setup();
        const heard: ApiError[][] = [];
        const stop = onWritesUndone((reasons) => heard.push(reasons));
        const [, deleted] = await overlapping(
          [true, () => grant("readonly", allow)],
          [false, () => deleteCis([ci.id]).then(() => undefined)],
        );
        stop();
        expect(deleted).toMatchObject({ status: 403 });
        expect(heard).toEqual([]);
      });

      it("still rejects with the write's own error if a listener throws", async () => {
        const { ci, allow } = setup();
        const heard: ApiError[][] = [];
        const stopBad = onWritesUndone(() => {
          throw new Error("listener bug");
        });
        const stop = onWritesUndone((reasons) => heard.push(reasons));
        const [granted] = await grantFailsAfterDelete(allow, ci.id);
        stopBad();
        stop();
        expect(granted).toMatchObject(NETWORK_ERROR);
        expect(heard).toHaveLength(1); // the next listener still heard it
        expect(getDb().cis.some((c) => c.id === ci.id)).toBe(true);
      });

      it("stops telling a listener once it stops listening", async () => {
        const { ci, allow } = setup();
        const heard: ApiError[][] = [];
        onWritesUndone((reasons) => heard.push(reasons))();
        await grantFailsAfterDelete(allow, ci.id);
        expect(heard).toEqual([]);
      });
    });

    it("refuses Undo of a delete for a role that may not create the CI", async () => {
      const { deleteCis } = await import("./cis");
      const ci = getDb().cis[0];
      network.succeed();
      const undo = await deleteCis([ci.id]);
      signInAs("readonly", (r) => ({
        permissions: {
          ...r.permissions,
          [ci.typeId]: { ...r.permissions[ci.typeId], create: false },
        },
      }));
      await expect(undo()).rejects.toMatchObject({ status: 403 });
      expect(getDb().cis.some((c) => c.id === ci.id)).toBe(false);
    });

    it("keeps a write the role was allowed to do anyway", async () => {
      const { updateCi } = await import("./cis");
      const ci = getDb().cis[0];
      await overlapping(
        [true, () => users().update("U-02", { team: "Failed" })],
        [false, () => updateCi(ci.id, { location: "Moved meanwhile" })],
      );
      expect(getDb().cis.find((c) => c.id === ci.id)?.location).toBe("Moved meanwhile");
    });
  });

  describe("createCis ids on replay", () => {
    const num = (id: string) => Number(id.replace("CI-", ""));
    const ciInput = (name: string) => {
      const ci = getDb().cis[0];
      return { ...ci, name, ipAddress: "", attributes: {} };
    };

    it("gives a new CI a free id when a failed delete brings back the highest one", async () => {
      const { createCis, deleteCis } = await import("./cis");
      const highest = [...getDb().cis].sort((a, b) => num(b.id) - num(a.id))[0];
      let created: CI[] = [];
      const [deleted, made] = await overlapping(
        [true, () => deleteCis([highest.id]).then(() => undefined)],
        [
          false,
          async () => {
            created = await createCis([ciInput("replay-id")]);
          },
        ],
      );
      expect(deleted).toMatchObject(NETWORK_ERROR);
      expect(made).toBeUndefined();
      const ids = getDb().cis.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length); // no duplicate ids
      expect(getDb().cis.find((c) => c.id === highest.id)).toEqual(highest);
      // The caller gets the id the store really holds.
      expect(getDb().cis.find((c) => c.id === created[0].id)?.name).toBe("replay-id");
      expect(num(created[0].id)).toBe(num(highest.id) + 1);
    });

    it("keeps a CI's id on replay when it is still free", async () => {
      const { createCis } = await import("./cis");
      const max = Math.max(...getDb().cis.map((c) => num(c.id)));
      let second: CI[] = [];
      await overlapping(
        [true, () => createCis([ciInput("first-fails")]).then(() => undefined)],
        [
          false,
          async () => {
            second = await createCis([ciInput("second-kept")]);
          },
        ],
      );
      // It got max + 2 on its first run, after the first create. That id is still free, so the
      // replay must not renumber it to max + 1: anyone holding it would point at nothing.
      expect(num(second[0].id)).toBe(max + 2);
      expect(getDb().cis.find((c) => c.id === second[0].id)?.name).toBe("second-kept");
      expect(getDb().cis.some((c) => c.name === "first-fails")).toBe(false);
    });

    it("never gives a moved CI the id another CI in its batch keeps", async () => {
      const { createCis, deleteCis } = await import("./cis");
      const highest = [...getDb().cis].sort((a, b) => num(b.id) - num(a.id))[0];
      const h = num(highest.id);
      let batch: CI[] = [];
      await overlapping(
        [true, () => deleteCis([highest.id]).then(() => undefined)],
        [
          false,
          async () => {
            batch = await createCis([ciInput("batch-a"), ciInput("batch-b")]);
          },
        ],
      );
      // First run (without the highest CI): a = h, b = h + 1. The replay brings the highest back,
      // so a must move, and b keeps h + 1: a must not take it.
      const [a, b] = batch;
      expect(num(b.id)).toBe(h + 1);
      expect(num(a.id)).toBe(h + 2);
      expect(getDb().cis.find((c) => c.id === b.id)?.name).toBe("batch-b");
      expect(getDb().cis.find((c) => c.id === a.id)?.name).toBe("batch-a");
      const ids = getDb().cis.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("returns the stored rows for a plain create", async () => {
      const { createCis } = await import("./cis");
      network.succeed();
      const [ci] = await createCis([ciInput("plain-create")]);
      expect(getDb().cis.find((c) => c.id === ci.id)).toEqual(ci);
    });
  });

  describe("deleteCis undo after a replay", () => {
    it("restores the CI as it really was, not with a failed edit", async () => {
      const { deleteCis, updateCi } = await import("./cis");
      // Owned by no one or by someone of every tenant, so the move itself is allowed.
      const everywhere = new Set(
        getDb()
          .users.filter((u) => u.allTenants)
          .map((u) => u.id),
      );
      const ci = getDb().cis.find((c) => !c.ownerId || everywhere.has(c.ownerId))!;
      const other = getDb().tenants.find((t) => t.id !== ci.tenantId)!;
      let undo: () => Promise<void> = async () => {};
      await overlapping(
        [true, () => updateCi(ci.id, { tenantId: other.id, location: "Failed move" })],
        [
          false,
          async () => {
            undo = await deleteCis([ci.id]);
          },
        ],
      );
      const deleted = getDb().audit.find(
        (a) => a.subject === "ci" && a.subjectId === ci.id && a.action === "delete",
      );
      expect(deleted?.oldValue).toBe(ci.name);
      network.succeed();
      await undo();
      const back = getDb().cis.find((c) => c.id === ci.id);
      expect(back?.tenantId).toBe(ci.tenantId);
      expect(back?.location).toBe(ci.location);
    });

    it("undoes a plain delete, relationships included", async () => {
      const { deleteCis } = await import("./cis");
      const rel = getDb().relationships[0];
      const before = getDb();
      network.succeed();
      const undo = await deleteCis([rel.sourceId]);
      expect(getDb().cis.some((c) => c.id === rel.sourceId)).toBe(false);
      await undo();
      expect(getDb().cis.find((c) => c.id === rel.sourceId)).toEqual(
        before.cis.find((c) => c.id === rel.sourceId),
      );
      expect(getDb().relationships.some((r) => r.id === rel.id)).toBe(true);
    });
  });

  it("ignores a failed write once the data was replaced some other way (start empty)", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const pending = users()
      .update("U-02", { team: "Failed" })
      .catch((e: unknown) => e);
    useDb.getState().startEmpty();
    const empty = getDb();
    expect(await pending).toMatchObject(NETWORK_ERROR);
    random.mockRestore();
    expect(getDb().users.find((u) => u.id === "U-02")?.team).not.toBe("Failed");
    expect(getDb().cis).toBe(empty.cis);
  });
});
