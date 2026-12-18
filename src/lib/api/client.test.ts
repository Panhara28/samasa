import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { Database } from "@/types";
import { ApiError, getDb, mutate, resource } from "./client";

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
  useSession.setState({ latency: false, simulateErrors: true });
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
