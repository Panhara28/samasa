import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { IPV4 } from "@/lib/validation";
import { createEmpty } from "@/lib/mock/empty";
import { createSeed } from "@/lib/mock/seed";
import { PAGES } from "@/lib/nav";
import { CI_STATUSES, ENVIRONMENTS, type CI, type Database } from "@/types";
import { PHASES, practiceCsv, TASK_MAP, TASKS } from "./setup";

const NOW = new Date("2026-06-15T12:00:00Z");
const STARTED = NOW.toISOString();
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();

/** A fresh empty system, as First setup starts from. */
const empty = (): Database => createEmpty(NOW);
const isDone = (id: string, db: Database) => TASK_MAP[id].check!(db, STARTED);

// The empty system has no CIs, changes or audit rows, so the fixtures borrow their shape from the seed.
const seed = createSeed(NOW);

let n = 0;
function ci(db: Database, overrides: Partial<CI> = {}): CI {
  n++;
  return {
    ...seed.cis[0],
    id: `ci-${n}`,
    name: `test-ci-${n}`,
    typeId: "server",
    status: "Active",
    source: "Manual",
    ownerId: db.users[0].id,
    tenantId: db.tenants[0].id,
    ...overrides,
  };
}

describe("setup plan structure", () => {
  it("gives every task a unique id, all reachable through TASK_MAP", () => {
    const ids = TASKS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(TASK_MAP).sort()).toEqual([...ids].sort());
    expect(TASKS).toEqual(PHASES.flatMap((p) => p.tasks));
  });

  it("only depends on tasks that exist, and never on itself", () => {
    for (const task of TASKS) {
      for (const dep of task.after) {
        expect(TASK_MAP[dep], `${task.id} depends on unknown task ${dep}`).toBeDefined();
        expect(dep).not.toBe(task.id);
      }
    }
  });

  it("has no dependency cycles", () => {
    const state = new Map<string, "visiting" | "done">();
    const visit = (id: string, path: string[]) => {
      if (state.get(id) === "done") return;
      expect(state.get(id), `cycle: ${[...path, id].join(" -> ")}`).not.toBe("visiting");
      state.set(id, "visiting");
      for (const dep of TASK_MAP[id].after) visit(dep, [...path, id]);
      state.set(id, "done");
    };
    for (const task of TASKS) visit(task.id, []);
  });

  it("links every task to a page that exists", () => {
    for (const task of TASKS) expect(PAGES[task.page], task.id).toBeDefined();
  });

  it("gives every task the text the coach shows", () => {
    for (const task of TASKS) {
      expect(task.title, task.id).not.toBe("");
      expect(task.why, task.id).not.toBe("");
      expect(task.result, task.id).not.toBe("");
      expect(task.steps.length, task.id).toBeGreaterThan(0);
    }
  });
});

describe("setup task checks", () => {
  it("ticks nothing on an empty system", () => {
    const db = empty();
    const done = TASKS.filter((t) => t.check?.(db, STARTED)).map((t) => t.id);
    expect(done).toEqual([]);
  });

  it("users: needs three active people", () => {
    const db = empty();
    const [admin] = db.users;
    db.users.push({ ...admin, id: "u-2" }, { ...admin, id: "u-3", active: false });
    expect(isDone("users", db)).toBe(false);
    db.users.push({ ...admin, id: "u-4" });
    expect(isDone("users", db)).toBe(true);
  });

  it("policy: only counts a policy changed after setup started", () => {
    const db = empty();
    db.policies[0] = { ...db.policies[0], updatedAt: STARTED };
    expect(isDone("policy", db)).toBe(false);
    db.policies[0] = { ...db.policies[0], updatedAt: later(1) };
    expect(isDone("policy", db)).toBe(true);
  });

  it("types: ticks once the CI types differ from the defaults", () => {
    const db = empty();
    db.ciTypes[0] = { ...db.ciTypes[0], name: `${db.ciTypes[0].name} (ours)` };
    expect(isDone("types", db)).toBe(true);
  });

  it("first: needs a CI added by hand, not a service", () => {
    const db = empty();
    db.cis.push(ci(db, { typeId: "service" }), ci(db, { source: "Import" }));
    expect(isDone("first", db)).toBe(false);
    db.cis.push(ci(db));
    expect(isDone("first", db)).toBe(true);
  });

  it("import: needs three imported CIs", () => {
    const db = empty();
    db.cis.push(ci(db, { source: "Import" }), ci(db, { source: "Import" }));
    expect(isDone("import", db)).toBe(false);
    db.cis.push(ci(db, { source: "Import" }));
    expect(isDone("import", db)).toBe(true);
  });

  it("owners: needs at least four live CIs, all with an owner; retired CIs don't count", () => {
    const db = empty();
    db.cis.push(ci(db), ci(db), ci(db));
    expect(isDone("owners", db)).toBe(false);
    db.cis.push(ci(db, { ownerId: null }));
    expect(isDone("owners", db)).toBe(false);
    db.cis[3] = { ...db.cis[3], status: "Retired" };
    db.cis.push(ci(db));
    expect(isDone("owners", db)).toBe(true);
  });

  it("links: needs three links that don't start from a service", () => {
    const db = empty();
    const [a, b, svc] = [ci(db), ci(db), ci(db, { typeId: "service" })];
    db.cis.push(a, b, svc);
    const link = (id: string, sourceId: string) => ({
      id,
      sourceId,
      targetId: b.id,
      type: "depends_on" as const,
      tenantId: a.tenantId,
    });
    db.relationships.push(link("r1", a.id), link("r2", a.id), link("r3", svc.id));
    expect(isDone("links", db)).toBe(false);
    db.relationships.push(link("r4", a.id));
    expect(isDone("links", db)).toBe(true);
  });

  it("precedence: ticks once the source order changes", () => {
    const db = empty();
    db.precedence = [...db.precedence].reverse();
    expect(isDone("precedence", db)).toBe(true);
  });

  it("update: needs an edit after an implemented change on the same CI", () => {
    const db = empty();
    const target = ci(db);
    db.cis.push(target);
    db.changes.push({
      ...seed.changes[0],
      ciIds: [target.id],
      state: "Implemented",
      createdAt: STARTED,
    });
    db.audit.push({
      ...seed.audit[0],
      action: "update",
      subject: "ci",
      subjectId: target.id,
      timestamp: STARTED,
    });
    expect(isDone("update", db)).toBe(false);
    db.audit[0] = { ...db.audit[0], timestamp: later(5) };
    expect(isDone("update", db)).toBe(true);
    db.changes[0] = { ...db.changes[0], state: "Approved" };
    expect(isDone("update", db)).toBe(false);
  });
});

describe("practiceCsv", () => {
  const parse = (csv: string) =>
    Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: "greedy" });

  it("has a header and five rows", () => {
    const { data, errors, meta } = parse(practiceCsv(empty()));
    expect(errors).toEqual([]);
    expect(meta.fields).toEqual([
      "Name",
      "Type",
      "Status",
      "Environment",
      "Owner",
      "Location",
      "IP address",
    ]);
    expect(data).toHaveLength(5);
  });

  it("imports into an empty system without errors", () => {
    const db = empty();
    const { data } = parse(practiceCsv(db));
    const typeNames = new Set(db.ciTypes.map((t) => t.name.toLowerCase()));
    const activeNames = new Set(db.users.filter((u) => u.active).map((u) => u.name));
    const names = data.map((r) => r.Name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const row of data) {
      expect(typeNames.has(row.Type.toLowerCase()), row.Type).toBe(true);
      expect(activeNames.has(row.Owner), row.Owner).toBe(true);
      expect(CI_STATUSES).toContain(row.Status);
      expect(ENVIRONMENTS).toContain(row.Environment);
      expect(IPV4.test(row["IP address"]), row["IP address"]).toBe(true);
    }
  });

  it("uses the current type names, so renamed types still match", () => {
    const db = empty();
    const i = db.ciTypes.findIndex((t) => t.id === "database");
    db.ciTypes[i] = { ...db.ciTypes[i], name: "Data store" };
    expect(parse(practiceCsv(db)).data.map((r) => r.Type)).toContain("Data store");
  });

  it("spreads rows over active people only", () => {
    const db = empty();
    const [admin] = db.users;
    db.users.push(
      { ...admin, id: "u-2", name: "Second Person" },
      { ...admin, id: "u-3", name: "Gone Person", active: false },
    );
    const owners = parse(practiceCsv(db)).data.map((r) => r.Owner);
    expect(owners).not.toContain("Gone Person");
    expect(new Set(owners)).toEqual(new Set([admin.name, "Second Person"]));
  });

  describe("with hostile names", () => {
    const HOSTILE = '=HYPERLINK("http://evil.invalid","click")';
    const cells = (csv: string) => Papa.parse<string[]>(csv, { skipEmptyLines: true }).data.flat();

    function hostileDb() {
      const db = empty();
      db.users[0] = { ...db.users[0], name: HOSTILE, email: "admin@example.com" };
      db.users.push({ ...db.users[0], id: "u-2", name: "Kim, Dara", email: "dara@example.com" });
      const i = db.ciTypes.findIndex((t) => t.id === "database");
      db.ciTypes[i] = { ...db.ciTypes[i], name: "@SUM(1,2)" };
      return db;
    }

    it("writes no cell a spreadsheet would run as a formula", () => {
      for (const cell of cells(practiceCsv(hostileDb()))) {
        expect(cell, cell).not.toMatch(/^[=+\-@\t\r]/);
      }
    });

    it("keeps names with commas in one column", () => {
      const { data, errors } = parse(practiceCsv(hostileDb()));
      expect(errors).toEqual([]);
      expect(data.map((r) => r.Owner)).toContain("Kim, Dara");
      for (const row of data) expect(Object.keys(row)).toHaveLength(7);
    });

    it("still imports, by falling back to the type id and the person's email", () => {
      const db = hostileDb();
      const { data } = parse(practiceCsv(db));
      const db1 = data.find((r) => r.Name === "shop-db-01")!;
      expect(db1.Type).toBe("database");
      expect(data.map((r) => r.Owner)).toContain("admin@example.com");
      for (const row of data) {
        const type = db.ciTypes.find((t) =>
          [t.name.toLowerCase(), t.id].includes(row.Type.toLowerCase()),
        );
        const owner = db.users.find((u) => [u.name, u.email].includes(row.Owner));
        expect(type, row.Type).toBeDefined();
        expect(owner?.active, row.Owner).toBe(true);
      }
    });
  });
});
