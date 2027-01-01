import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeness } from "@/lib/domain";
import { createSeed } from "@/lib/mock/seed";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CIType, Change, Problem } from "@/types";
import { getDb } from "./client";
import {
  changesApi,
  decideChange,
  deleteCiType,
  finishScan,
  ignoreConflict,
  linkIncidentToProblem,
  markNotificationsRead,
  mergeConflict,
  notificationsApi,
  raiseProblem,
  resolveDrift,
  runWorkflow,
  saveCiType,
  saveService,
  swapHaRoles,
  takeHaNodeOffline,
} from "./operations";

// The writes that pages used to make themselves, now in the api layer.
const NOW = new Date("2026-06-15T12:00:00Z");

beforeEach(() => {
  useDb.setState({ db: createSeed(NOW) });
  useSession.setState({ latency: false, simulateErrors: false, userId: "U-01" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("saveCiType", () => {
  const newType = (): CIType => ({
    id: "e2e-type",
    name: "Test Type",
    icon: "box",
    category: "Hardware",
    description: "",
    attributes: [],
  });

  it("adds a new type and gives every role permissions on it", async () => {
    await saveCiType(newType());
    const db = getDb();
    expect(db.ciTypes.some((t) => t.id === "e2e-type")).toBe(true);
    const perm = (id: string) => db.roles.find((r) => r.id === id)?.permissions["e2e-type"];
    expect(perm("admin")).toEqual({ view: true, create: true, edit: true, delete: true });
    expect(perm("owner")).toEqual({ view: true, create: false, edit: true, delete: false });
    expect(perm("readonly")).toEqual({ view: true, create: false, edit: false, delete: false });
  });

  it("updates a type in place, rescores its CIs, and leaves role permissions alone", async () => {
    const before = getDb();
    const type = before.ciTypes.find((t) => before.cis.some((c) => c.typeId === t.id))!;
    const changed = {
      ...type,
      attributes: [
        ...type.attributes,
        { key: "extra", label: "Extra", type: "text" as const, required: true },
      ],
    };
    await saveCiType(changed);
    const db = getDb();
    expect(db.ciTypes).toHaveLength(before.ciTypes.length);
    expect(db.ciTypes.find((t) => t.id === type.id)).toEqual(changed);
    expect(db.roles).toEqual(before.roles);
    for (const c of db.cis.filter((x) => x.typeId === type.id))
      expect(c.completenessScore).toBe(completeness(c, changed));
  });
});

it("deleteCiType removes only that type", async () => {
  const before = getDb().ciTypes;
  await deleteCiType(before[0].id);
  expect(getDb().ciTypes).toEqual(before.slice(1));
});

describe("saveService", () => {
  it("adds links for new supporting CIs and drops links for removed ones", async () => {
    const db0 = getDb();
    const s = db0.services.find((x) => x.supportingCiIds.length > 0)!;
    const links = () =>
      getDb()
        .relationships.filter((r) => r.sourceId === s.ciId && r.type === "depends_on")
        .map((r) => r.targetId)
        .sort();
    const dropped = s.supportingCiIds[0];
    const added = db0.cis.find((c) => c.id !== s.ciId && !s.supportingCiIds.includes(c.id))!.id;
    const supportingCiIds = [...s.supportingCiIds.slice(1), added];

    await saveService({ ...s, supportingCiIds });
    expect(links()).toContain(added);
    expect(links()).not.toContain(dropped);
    expect(getDb().services.find((x) => x.id === s.id)!.supportingCiIds).toEqual(supportingCiIds);
    // Links that aren't this service's depends_on links are untouched.
    const others = (db: typeof db0) =>
      db.relationships.filter((r) => !(r.sourceId === s.ciId && r.type === "depends_on"));
    expect(others(getDb())).toEqual(others(db0));
  });

  it("records each added and removed link in the audit trail of the service's CI", async () => {
    useSession.setState({ userId: "U-02" });
    const db0 = getDb();
    const s = db0.services.find((x) => x.supportingCiIds.length > 0)!;
    const name = (id: string) => db0.cis.find((c) => c.id === id)!.name;
    const dropped = s.supportingCiIds[0];
    const added = db0.cis.find((c) => c.id !== s.ciId && !s.supportingCiIds.includes(c.id))!.id;

    await saveService({ ...s, supportingCiIds: [...s.supportingCiIds.slice(1), added] });
    const rows = getDb().audit.slice(0, getDb().audit.length - db0.audit.length);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subject: "ci",
          subjectId: s.ciId,
          action: "relate",
          field: "depends_on",
          oldValue: null,
          newValue: name(added),
          userId: "U-02",
        }),
        expect.objectContaining({
          subject: "ci",
          subjectId: s.ciId,
          action: "relate",
          field: "depends_on",
          oldValue: name(dropped),
          newValue: null,
          userId: "U-02",
        }),
      ]),
    );
    expect(getDb().audit.slice(rows.length)).toEqual(db0.audit); // older rows untouched
  });

  it("records nothing when the links do not change", async () => {
    const s = getDb().services[0];
    const audit = getDb().audit;
    await saveService({ ...s, name: "Renamed only" });
    expect(getDb().audit).toEqual(audit);
  });

  it("keeps the service's CI and tenant on an edit, whatever the caller passes", async () => {
    const db0 = getDb();
    const s = db0.services.find((x) => x.supportingCiIds.length > 0)!;
    const other =
      db0.cis.find((c) => c.id !== s.ciId && c.tenantId !== s.tenantId) ??
      db0.cis.find((c) => c.id !== s.ciId)!;
    const linksOf = (ciId: string) => getDb().relationships.filter((r) => r.sourceId === ciId);
    const otherLinks = linksOf(other.id);

    await saveService({ ...s, name: "Moved?", ciId: other.id, tenantId: other.tenantId });
    const saved = getDb().services.find((x) => x.id === s.id)!;
    expect(saved).toMatchObject({ name: "Moved?", ciId: s.ciId, tenantId: s.tenantId });
    expect(linksOf(other.id)).toEqual(otherLinks); // nothing added to the other CI
    expect(
      linksOf(s.ciId)
        .filter((r) => r.type === "depends_on")
        .map((r) => r.targetId)
        .sort(),
    ).toEqual([...s.supportingCiIds].sort());
  });

  it("adds a service that is new", async () => {
    const s = { ...getDb().services[0], id: "SVC-NEW", supportingCiIds: [] };
    await saveService(s);
    expect(getDb().services.at(-1)).toEqual(s);
  });
});

describe("runWorkflow", () => {
  it("counts the run and, with an approval step, raises a pending approval by whoever ran it", async () => {
    useSession.setState({ userId: "U-02" });
    const w = getDb().workflows.find((x) => x.steps.some((s) => s.kind === "approve"))!;
    const approvals = getDb().approvals.length;
    await runWorkflow(w);
    const db = getDb();
    expect(db.workflows.find((x) => x.id === w.id)!.runs).toBe(w.runs + 1);
    expect(db.approvals).toHaveLength(approvals + 1);
    expect(db.approvals[0]).toMatchObject({
      workflowId: w.id,
      requesterId: "U-02",
      status: "Pending",
    });
  });

  it("raises no approval for a workflow without an approval step", async () => {
    const w = { ...getDb().workflows[0], steps: [] };
    const approvals = getDb().approvals;
    await runWorkflow(w);
    expect(getDb().approvals).toEqual(approvals);
  });
});

describe("problems and incidents", () => {
  it("linkIncidentToProblem moves an incident from its old problem to the new one", async () => {
    const db0 = getDb();
    const [from, to] = db0.problems;
    const incidentId = db0.incidents[0].id;
    await linkIncidentToProblem(incidentId, from.id);
    await linkIncidentToProblem(incidentId, to.id);
    const db = getDb();
    expect(db.incidents.find((i) => i.id === incidentId)!.problemId).toBe(to.id);
    expect(db.problems.find((p) => p.id === to.id)!.incidentIds).toContain(incidentId);
    expect(db.problems.find((p) => p.id === from.id)!.incidentIds).not.toContain(incidentId);
  });

  it("linkIncidentToProblem does not list an incident twice", async () => {
    const db0 = getDb();
    const p = db0.problems[0];
    const incidentId = db0.incidents[0].id;
    await linkIncidentToProblem(incidentId, p.id);
    await linkIncidentToProblem(incidentId, p.id);
    const ids = getDb().problems.find((x) => x.id === p.id)!.incidentIds;
    expect(ids.filter((x) => x === incidentId)).toHaveLength(1);
  });

  it("raiseProblem adds the problem first and points its incidents at it", async () => {
    const db0 = getDb();
    const incidentIds = db0.incidents.slice(0, 2).map((i) => i.id);
    const problem: Problem = { ...db0.problems[0], id: "PRB-999", incidentIds };
    await raiseProblem(problem);
    const db = getDb();
    expect(db.problems[0]).toEqual({ ...problem, ownerId: "U-01" }); // the signed-in user owns it
    for (const id of incidentIds)
      expect(db.incidents.find((i) => i.id === id)!.problemId).toBe("PRB-999");
    const others = db.incidents.filter((i) => !incidentIds.includes(i.id));
    expect(others).toEqual(db0.incidents.filter((i) => !incidentIds.includes(i.id)));
  });
});

describe("markNotificationsRead", () => {
  it("marks one notification read", async () => {
    const before = getDb().notifications;
    const target = before[0].id;
    await markNotificationsRead(target);
    for (const n of getDb().notifications)
      expect(n.read).toBe(n.id === target ? true : before.find((b) => b.id === n.id)!.read);
  });

  it("marks all read when no id is given", async () => {
    await markNotificationsRead();
    expect(getDb().notifications.every((n) => n.read)).toBe(true);
  });
});

it("swapHaRoles promotes the standby and demotes the primary", async () => {
  const nodes = getDb().haNodes;
  const primary = nodes.find((n) => n.role === "Primary")!;
  const standby = nodes.find((n) => n.role === "Standby")!;
  await swapHaRoles(primary.id, standby.id);
  const db = getDb();
  expect(db.haNodes.find((n) => n.id === standby.id)).toMatchObject({ role: "Primary", lagMs: 0 });
  expect(db.haNodes.find((n) => n.id === primary.id)!.role).toBe("Standby");
  const others = (list: typeof nodes) =>
    list.filter((n) => n.id !== primary.id && n.id !== standby.id);
  expect(others(db.haNodes)).toEqual(others(nodes));
});

describe("permission checks", () => {
  // Seed users: U-01 Admin, U-02 CMDB Manager, U-03 CI Owner, U-04 Helpdesk, U-05 Auditor, U-06 Read-only.
  const as = (userId: string) => useSession.setState({ userId });
  const service = () => getDb().services[0];
  const newType = (): CIType => ({
    id: "perm-type",
    name: "Perm Type",
    icon: "box",
    category: "Hardware",
    description: "",
    attributes: [],
  });
  // Helpdesk (U-04) works in Head Office (T-1), so these use rows of that tenant.
  const hq = <T extends { tenantId: string }>(rows: T[]) => rows.find((x) => x.tenantId === "T-1")!;
  const problem = (): Problem => ({ ...hq(getDb().problems), id: "PRB-998", incidentIds: [] });
  const approver = () => getDb().workflows[0];
  const ha = () => {
    const nodes = getDb().haNodes;
    return [
      nodes.find((n) => n.role === "Primary")!.id,
      nodes.find((n) => n.role === "Standby")!.id,
    ];
  };

  const cases: [
    name: string,
    write: () => Promise<void>,
    allowed: string,
    refused: string,
    role: string,
  ][] = [
    ["saveCiType", () => saveCiType(newType()), "U-02", "U-03", "CI Owner"],
    ["deleteCiType", () => deleteCiType(getDb().ciTypes[0].id), "U-02", "U-03", "CI Owner"],
    [
      "saveService (edit)",
      () => saveService({ ...service(), name: "Renamed" }),
      "U-03",
      "U-04",
      "Helpdesk",
    ],
    [
      "saveService (new)",
      () => saveService({ ...service(), id: "SVC-NEW", supportingCiIds: [] }),
      "U-02",
      "U-03",
      "CI Owner",
    ],
    ["runWorkflow", () => runWorkflow(approver()), "U-02", "U-03", "CI Owner"],
    [
      "linkIncidentToProblem",
      () => linkIncidentToProblem(hq(getDb().incidents).id, hq(getDb().problems).id),
      "U-04",
      "U-05",
      "Auditor",
    ],
    ["raiseProblem", () => raiseProblem(problem()), "U-04", "U-05", "Auditor"],
    [
      "swapHaRoles",
      () => swapHaRoles(...(ha() as [string, string])),
      "U-01",
      "U-02",
      "CMDB Manager",
    ],
  ];

  cases.push([
    "takeHaNodeOffline",
    () => takeHaNodeOffline(ha()[0]),
    "U-01",
    "U-02",
    "CMDB Manager",
  ]);

  it("raiseProblem makes whoever raises it the owner, whatever the caller passes", async () => {
    as("U-04");
    await raiseProblem({ ...problem(), ownerId: "U-01" });
    expect(getDb().problems[0]).toMatchObject({ id: "PRB-998", ownerId: "U-04" });
  });

  it.each(cases)(
    "%s refuses a role the page hides it from, and changes nothing",
    async (_n, write, _ok, refused, role) => {
      as(refused);
      const before = getDb();
      await expect(write()).rejects.toMatchObject({ name: "ApiError", status: 403 });
      await expect(write()).rejects.toThrow(`The ${role} role cannot`);
      expect(getDb()).toEqual(before);
    },
  );

  it.each(cases)("%s still works for a role the page shows it to", async (_n, write, allowed) => {
    as(allowed);
    const before = getDb();
    await write();
    expect(getDb()).not.toEqual(before);
  });

  it("markNotificationsRead works for every role, even Read-only, on the user's own tenants", async () => {
    as("U-06"); // Head Office
    // Make sure one unread notification is Regional Branches', whatever the seed drew.
    useDb.setState((s) => ({
      db: {
        ...s.db,
        notifications: s.db.notifications.map((n, i) =>
          i === 0 ? { ...n, tenantId: "T-2", read: false } : n,
        ),
      },
    }));
    const before = getDb().notifications;
    await markNotificationsRead();
    for (const n of getDb().notifications) {
      const was = before.find((x) => x.id === n.id)!;
      expect(n.read, n.id).toBe(n.tenantId === undefined || n.tenantId === "T-1" ? true : was.read);
    }
    expect(before.some((n) => n.tenantId === "T-2" && !n.read)).toBe(true); // the case is covered
  });
});

describe("finishScan", () => {
  it("marks as seen only CIs of the scan's own tenant", async () => {
    const db0 = getDb();
    const scan = db0.scans.find((x) => x.tenantId === "T-1")!;
    const mine = db0.cis.find((c) => c.tenantId === "T-1")!;
    const theirs = db0.cis.find((c) => c.tenantId === "T-2")!;
    const results = [mine, theirs].map((c) => ({ hostname: c.name }) as never);
    const run = {
      id: "RUN-T",
      startedAt: "",
      durationSec: 1,
      found: 2,
      created: 0,
      updated: 2,
      status: "Completed" as const,
    };
    await finishScan(scan.id, run, results);
    const db = getDb();
    expect(db.cis.find((c) => c.id === mine.id)!.lastSeen).not.toBe(mine.lastSeen);
    expect(db.cis.find((c) => c.id === theirs.id)!.lastSeen).toBe(theirs.lastSeen);
  });
});

describe("audit entries beyond CIs", () => {
  /** The events a write added, newest first. */
  const added = (before: number) => getDb().audit.slice(0, getDb().audit.length - before);
  /** Events of one save come in no set order: compare as sets. */
  const same = (got: unknown[][], want: unknown[][]) =>
    expect(got.map((x) => JSON.stringify(x)).sort()).toEqual(
      want.map((x) => JSON.stringify(x)).sort(),
    );

  it("records a new CI type, each changed part of one, and its deletion, with no tenant", async () => {
    const n0 = getDb().audit.length;
    const type: CIType = { ...getDb().ciTypes[0], id: "type-new", name: "Edge box" };
    await saveCiType(type);
    await saveCiType({ ...type, name: "Edge router", description: "Branch routers" });
    await saveCiType({ ...type, name: "Edge router", description: "Branch routers" }); // no change
    await deleteCiType(type.id);
    const events = added(n0);
    same(
      events.map((e) => [e.subject, e.action, e.field, e.oldValue, e.newValue]),
      [
        ["ciType", "create", null, null, "Edge box"],
        ["ciType", "update", "name", "Edge box", "Edge router"],
        ["ciType", "update", "description", type.description, "Branch routers"],
        ["ciType", "delete", null, "Edge router", null],
      ],
    );
    expect(events.every((e) => e.subjectId === type.id && e.tenantId === undefined)).toBe(true);
    expect(events.every((e) => e.userId === "U-01")).toBe(true);
  });

  it("shows an attribute change that keeps the label", async () => {
    const type = getDb().ciTypes.find((t) => t.attributes.length)!;
    const n0 = getDb().audit.length;
    const attributes = type.attributes.map((x, i) =>
      i === 0 ? { ...x, required: !x.required } : x,
    );
    await saveCiType({ ...type, attributes });
    const [e] = added(n0);
    expect(e).toMatchObject({ subject: "ciType", field: "attributes" });
    expect(e.oldValue).not.toBe(e.newValue);
  });

  it("records a workflow test run", async () => {
    const n0 = getDb().audit.length;
    const w = getDb().workflows[0];
    await runWorkflow(w);
    expect(added(n0)).toEqual([
      expect.objectContaining({
        subject: "workflow",
        subjectId: w.id,
        subjectName: w.name,
        action: "update",
        field: "runs",
        oldValue: String(w.runs),
        newValue: String(w.runs + 1),
      }),
    ]);
  });

  it("records a raised problem and incidents joining and leaving problems, in their tenant", async () => {
    const db0 = getDb();
    const [from, to] = db0.problems;
    const incidentId = db0.incidents.find((i) => !from.incidentIds.includes(i.id))!.id;
    const problem: Problem = { ...from, id: "PRB-999", title: "Disk fills up", incidentIds: [] };
    await raiseProblem(problem);
    await linkIncidentToProblem(incidentId, from.id);
    await linkIncidentToProblem(incidentId, to.id);
    await linkIncidentToProblem(incidentId, to.id); // already there: nothing new
    const events = added(db0.audit.length);
    same(
      events.map((e) => [e.subjectId, e.action, e.oldValue, e.newValue]),
      [
        ["PRB-999", "create", null, "Disk fills up"],
        [from.id, "relate", null, incidentId],
        // Moving it: it leaves one problem and joins the other.
        [to.id, "relate", null, incidentId],
        [from.id, "relate", incidentId, null],
      ],
    );
    expect(events.every((e) => e.subject === "problem")).toBe(true);
    for (const e of events)
      expect(e.tenantId, e.id).toBe(
        e.subjectId === "PRB-999"
          ? problem.tenantId
          : getDb().problems.find((p) => p.id === e.subjectId)!.tenantId,
      );
  });

  it("records a failover: the node going offline and both roles swapping", async () => {
    const [primary, standby] = [
      getDb().haNodes.find((n) => n.role === "Primary")!,
      getDb().haNodes.find((n) => n.role === "Standby")!,
    ];
    const n0 = getDb().audit.length;
    await takeHaNodeOffline(primary.id);
    await takeHaNodeOffline(primary.id); // already offline: nothing new
    await swapHaRoles(primary.id, standby.id);
    same(
      added(n0).map((e) => [e.subject, e.subjectId, e.field, e.oldValue, e.newValue]),
      [
        ["haNode", primary.id, "status", primary.status, "Offline"],
        ["haNode", primary.id, "role", "Primary", "Standby"],
        ["haNode", standby.id, "role", "Standby", "Primary"],
      ],
    );
  });

  it("writes nothing to the audit trail when the write is refused", async () => {
    useSession.setState({ userId: "U-06" }); // Read-only
    const before = getDb().audit;
    await expect(saveCiType({ ...getDb().ciTypes[0], name: "x" })).rejects.toMatchObject({
      status: 403,
    });
    expect(getDb().audit).toEqual(before);
  });
});

describe("resolveDrift", () => {
  // DRF-01's CI belongs to nobody; give it to the CI Owner, who can edit it but not approve.
  const ownedDrift = () => {
    const d = getDb().drift.find((x) => x.id === "DRF-01")!;
    useDb.setState((s) => ({
      db: {
        ...s.db,
        cis: s.db.cis.map((c) => (c.id === d.ciId ? { ...c, ownerId: "U-03" } : c)),
        users: s.db.users.map((u) => (u.id === "U-03" ? { ...u, allTenants: true } : u)),
      },
    }));
    return d;
  };

  it("refuses a CI Owner accepting drift into the approved baseline, and saves nothing", async () => {
    const d = ownedDrift();
    useSession.setState({ userId: "U-03" });
    const before = getDb();
    await expect(resolveDrift(d, "Accepted")).rejects.toMatchObject({ status: 403 });
    expect(getDb().baselines).toEqual(before.baselines);
    expect(getDb().drift).toEqual(before.drift);
    expect(getDb().audit).toEqual(before.audit);
  });

  it("lets the CI Owner revert their own CI to the baseline", async () => {
    const d = ownedDrift();
    useSession.setState({ userId: "U-03" });
    await resolveDrift(d, "Reverted");
    expect(getDb().drift.find((x) => x.id === d.id)?.status).toBe("Reverted");
    expect(String(getDb().cis.find((c) => c.id === d.ciId)?.attributes[d.field])).toBe(d.expected);
  });

  it("accepts as an approver: baseline takes the value, names them, and records it", async () => {
    const d = getDb().drift.find((x) => x.id === "DRF-01")!;
    const b = getDb().baselines.find((x) => x.id === d.baselineId)!;
    useSession.setState({ userId: "U-02" });
    const n0 = getDb().audit.length;
    await resolveDrift(d, "Accepted");
    expect(getDb().baselines.find((x) => x.id === b.id)).toMatchObject({
      approvedBy: "U-02",
      snapshot: { ...b.snapshot, [d.field]: d.actual },
    });
    expect(getDb().audit.slice(0, getDb().audit.length - n0)).toEqual([
      expect.objectContaining({
        subject: "baseline",
        subjectId: b.id,
        field: d.field,
        newValue: d.actual,
        userId: "U-02",
      }),
    ]);
    await expect(resolveDrift(d, "Accepted")).rejects.toMatchObject({ status: 409 });
  });
});

describe("resolveDrift without a baseline", () => {
  it("refuses accepting drift whose baseline is gone, and leaves the drift open", async () => {
    const d = getDb().drift.find((x) => x.id === "DRF-01")!;
    useDb.setState((s) => ({
      db: { ...s.db, baselines: s.db.baselines.filter((b) => b.id !== d.baselineId) },
    }));
    useSession.setState({ userId: "U-02" });
    await expect(resolveDrift(d, "Accepted")).rejects.toMatchObject({ status: 404 });
    expect(getDb().drift.find((x) => x.id === d.id)?.status).toBe("Open");
  });
});

describe("decideChange", () => {
  const pendingBy = (notUser: string) =>
    getDb().changes.find((c) => c.state === "Pending" && c.requesterId !== notUser)!;

  it("approves a pending change, names the approver, and records the decision", async () => {
    useSession.setState({ userId: "U-02" }); // CMDB Manager
    const c = pendingBy("U-02");
    const n0 = getDb().audit.length;
    await decideChange(c.id, "Approved", "Looks safe");
    expect(getDb().changes.find((x) => x.id === c.id)).toMatchObject({
      state: "Approved",
      approverId: "U-02",
      decisionNote: "Looks safe",
    });
    expect(getDb().audit.slice(0, getDb().audit.length - n0)).toEqual([
      expect.objectContaining({
        subject: "change",
        subjectId: c.id,
        field: "state",
        oldValue: "Pending",
        newValue: "Approved",
        userId: "U-02",
        tenantId: c.tenantId,
      }),
    ]);
  });

  it("refuses the requester deciding their own change, and saves nothing", async () => {
    const c = getDb().changes.find((x) => x.state === "Pending")!;
    useDb.setState((s) => ({
      db: {
        ...s.db,
        changes: s.db.changes.map((x) => (x.id === c.id ? { ...x, requesterId: "U-02" } : x)),
      },
    }));
    useSession.setState({ userId: "U-02" });
    const before = getDb();
    await expect(decideChange(c.id, "Approved", null)).rejects.toMatchObject({ status: 403 });
    expect(getDb().changes).toEqual(before.changes);
    expect(getDb().audit).toEqual(before.audit);
  });

  it("refuses re-deciding a change and keeps the approver when it is implemented", async () => {
    useSession.setState({ userId: "U-02" });
    const c = pendingBy("U-02");
    await decideChange(c.id, "Rejected", "Too risky");
    await expect(decideChange(c.id, "Approved", null)).rejects.toMatchObject({ status: 409 });
    const d = pendingBy("U-02");
    await decideChange(d.id, "Approved", "ok");
    useSession.setState({ userId: "U-01" });
    await decideChange(d.id, "Implemented", null);
    expect(getDb().changes.find((x) => x.id === d.id)).toMatchObject({
      state: "Implemented",
      approverId: "U-02",
      decisionNote: "ok",
    });
  });
});

describe("changesApi", () => {
  const draft = (over: Partial<Change> = {}): Change => ({
    ...getDb().changes[0],
    id: "CHG-NEW",
    state: "Pending",
    requesterId: "U-02",
    approverId: null,
    decisionNote: null,
    ...over,
  });

  it("creates a pending change asked for by its creator", async () => {
    useSession.setState({ userId: "U-02" });
    await changesApi.create(draft());
    expect(getDb().changes.find((c) => c.id === "CHG-NEW")?.state).toBe("Pending");
  });

  it.each([
    ["already approved", { state: "Approved" as const }],
    ["asked for by someone else", { requesterId: "U-04" }],
    ["with an approver", { approverId: "U-02" }],
  ])("refuses creating a change %s", async (_, over) => {
    useSession.setState({ userId: "U-02" });
    await expect(changesApi.create(draft(over))).rejects.toMatchObject({ status: 403 });
    expect(getDb().changes.some((c) => c.id === "CHG-NEW")).toBe(false);
  });

  it("refuses an edit that sets the decision, so self-approval can't go around decideChange", async () => {
    const c = getDb().changes.find((x) => x.state === "Pending")!;
    useSession.setState({ userId: c.requesterId === "U-02" ? "U-02" : "U-01" });
    const me = getDb().users.find((u) => u.id === useSession.getState().userId)!;
    useDb.setState((s) => ({
      db: {
        ...s.db,
        changes: s.db.changes.map((x) => (x.id === c.id ? { ...x, requesterId: me.id } : x)),
      },
    }));
    const before = getDb().changes;
    await expect(
      changesApi.update(c.id, { state: "Approved", approverId: me.id }),
    ).rejects.toMatchObject({ status: 403 });
    expect(getDb().changes).toEqual(before);
    // Other fields stay editable.
    await changesApi.update(c.id, { title: "Renamed" });
    expect(getDb().changes.find((x) => x.id === c.id)?.title).toBe("Renamed");
  });
});

describe("decideChange status codes", () => {
  it("answers a requester's impossible step with a conflict, not a permission refusal", async () => {
    const c = getDb().changes.find((x) => x.state === "Pending")!;
    useDb.setState((s) => ({
      db: {
        ...s.db,
        changes: s.db.changes.map((x) =>
          x.id === c.id ? { ...x, state: "Rejected" as const, requesterId: "U-02" } : x,
        ),
      },
    }));
    useSession.setState({ userId: "U-02" });
    await expect(decideChange(c.id, "Approved", null)).rejects.toMatchObject({ status: 409 });
  });

  it("hides a change in another tenant", async () => {
    const c = getDb().changes.find((x) => x.state === "Pending" && x.tenantId !== "T-1")!;
    useSession.setState({ userId: "U-01" });
    useDb.setState((s) => ({
      db: {
        ...s.db,
        users: s.db.users.map((u) =>
          u.id === "U-01" ? { ...u, allTenants: false, tenantIds: ["T-1"] } : u,
        ),
      },
    }));
    await expect(decideChange(c.id, "Approved", null)).rejects.toMatchObject({ status: 404 });
  });
});

describe("discovery writes", () => {
  const run = {
    id: "RUN-X",
    startedAt: "",
    durationSec: 1,
    found: 1,
    created: 0,
    updated: 1,
    status: "Completed" as const,
  };
  const openConflict = () => getDb().conflicts.find((c) => c.status === "Open")!;

  it("refuses a role without discovery rights, and saves nothing", async () => {
    useSession.setState({ userId: "U-06" }); // Read-only
    const before = getDb();
    const c = openConflict();
    await expect(finishScan(before.scans[0].id, run, [])).rejects.toMatchObject({ status: 403 });
    await expect(ignoreConflict(c.id)).rejects.toMatchObject({ status: 403 });
    await expect(
      mergeConflict(c, Object.fromEntries(c.fields.map((f) => [f.field, "right" as const]))),
    ).rejects.toMatchObject({ status: 403 });
    expect(getDb().scans).toEqual(before.scans);
    expect(getDb().conflicts).toEqual(before.conflicts);
    expect(getDb().cis).toEqual(before.cis);
    expect(getDb().audit).toEqual(before.audit);
  });

  it("records a finished scan in the audit trail", async () => {
    useSession.setState({ userId: "U-01" });
    const scan = getDb().scans[0];
    await finishScan(scan.id, run, [{ hostname: "x" } as never]);
    expect(getDb().audit[0]).toMatchObject({
      subject: "scan",
      subjectId: scan.id,
      field: "results",
      newValue: "1 devices",
      userId: "U-01",
    });
  });

  it("settles a conflict once", async () => {
    useSession.setState({ userId: "U-01" });
    const c = openConflict();
    await ignoreConflict(c.id);
    expect(getDb().conflicts.find((x) => x.id === c.id)?.status).toBe("Ignored");
    await expect(ignoreConflict(c.id)).rejects.toMatchObject({ status: 409 });
    await expect(mergeConflict(c, {})).rejects.toMatchObject({ status: 409 });
  });
});

describe("notificationsApi", () => {
  it("refuses a notification that links outside the app", async () => {
    useSession.setState({ userId: "U-01" });
    const n = getDb().notifications[0];
    await expect(
      notificationsApi.create({ ...n, id: "NTF-X", href: "https://example.com" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(notificationsApi.update(n.id, { href: "//example.com" })).rejects.toMatchObject({
      status: 403,
    });
    await notificationsApi.create({ ...n, id: "NTF-Y", href: "/cis" });
    expect(getDb().notifications.some((x) => x.id === "NTF-Y")).toBe(true);
  });
});

describe("mergeConflict uses the stored conflict", () => {
  it("ignores a CI and values the caller made up", async () => {
    useSession.setState({ userId: "U-01" });
    const c = getDb().conflicts.find((x) => x.status === "Open" && x.fields.length)!;
    const other = getDb().cis.find((x) => x.id !== c.ciId && x.tenantId === c.tenantId)!;
    const forged = {
      ...c,
      ciId: other.id,
      fields: c.fields.map((f) => ({ ...f, right: "forged" })),
    };
    await mergeConflict(
      forged,
      Object.fromEntries(c.fields.map((f) => [f.field, "right" as const])),
    );
    expect(getDb().cis.find((x) => x.id === other.id)).toEqual(other);
    const merged = getDb().cis.find((x) => x.id === c.ciId)!;
    expect(JSON.stringify(merged)).not.toContain('"forged"');
    expect(getDb().conflicts.find((x) => x.id === c.id)?.status).toBe("Merged");
  });
});

describe("merging and reverting are one save", () => {
  /** A network that answers the first request and drops the second: a split action is caught out. */
  const secondRequestFails = () => {
    useSession.setState({ simulateErrors: true });
    vi.spyOn(Math, "random").mockReturnValueOnce(0.9).mockReturnValueOnce(0.1).mockReturnValue(0.9);
  };

  it("a revert changes the CI only together with settling the drift", async () => {
    const d = getDb().drift.find((x) => x.id === "DRF-01")!;
    const was = getDb().cis.find((c) => c.id === d.ciId)!.attributes[d.field];
    secondRequestFails();
    await resolveDrift(d, "Reverted").catch(() => undefined);
    const ciChanged = getDb().cis.find((c) => c.id === d.ciId)!.attributes[d.field] !== was;
    const settled = getDb().drift.find((x) => x.id === d.id)!.status === "Reverted";
    expect(ciChanged).toBe(settled);
  });

  it("a merge changes the CI only together with closing the conflict", async () => {
    const c = getDb().conflicts.find((x) => x.status === "Open" && x.fields.length)!;
    const before = getDb().cis.find((x) => x.id === c.ciId)!;
    secondRequestFails();
    await mergeConflict(
      c,
      Object.fromEntries(c.fields.map((f) => [f.field, "right" as const])),
    ).catch(() => undefined);
    const ciChanged = getDb().cis.find((x) => x.id === c.ciId) !== before;
    const merged = getDb().conflicts.find((x) => x.id === c.id)!.status === "Merged";
    expect(ciChanged).toBe(merged);
  });
});
