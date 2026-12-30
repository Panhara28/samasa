import { describe, expect, it } from "vitest";
import { PAGES } from "@/lib/nav";
import { AUDIT_SUBJECTS, type Capability } from "@/types";
import {
  auditChange,
  auditValue,
  auditVisible,
  rowEvents,
  rowName,
  rowTenant,
  SUBJECT_ICON,
  SUBJECT_LABEL,
  SUBJECT_PAGE,
  subjectHref,
} from "./audit";

describe("subjectHref", () => {
  it.each([
    ["ci", "CI-0001", "/cis/CI-0001"],
    ["problem", "PRB-1 & 2", "/problems?id=PRB-1%20%26%202"],
    ["ciType", "server", "/ci-types"],
    ["workflow", "WF-1", "/workflows"],
    ["haNode", "N-1", "/health"],
  ] as const)("%s %s goes to %s", (subject, subjectId, href) => {
    expect(subjectHref({ subject, subjectId, action: "update" })).toBe(href);
  });

  it("has nowhere to go once the thing is deleted", () => {
    expect(subjectHref({ subject: "ci", subjectId: "CI-1", action: "delete" })).toBeNull();
  });
});

describe("labels and icons", () => {
  it("names every kind, and gives every kind but CIs an icon", () => {
    for (const k of AUDIT_SUBJECTS) {
      expect(SUBJECT_LABEL[k]).toBeTruthy();
      if (k !== "ci") expect(SUBJECT_ICON[k]).toBeTruthy();
    }
  });
});

describe("auditValue", () => {
  it.each([
    ["text", "text"],
    [[{ label: "IP" }, { label: "Rack" }], "IP, Rack"],
    [
      [
        { label: "IP", type: "text", required: true },
        { label: "Size", type: "select", required: false, options: ["S", "M"] },
      ],
      "IP (text, required), Size (select, S/M)",
    ],
    [["a", "b"], "a, b"],
    [3, "3"],
    [{ a: 1 }, '{"a":1}'],
    [undefined, ""],
    [
      [
        { id: "c1", text: "Rebooted" },
        { id: "c2", text: "Fixed" },
      ],
      "Rebooted, Fixed",
    ],
    [[{ id: "x", n: 1 }], '{"id":"x","n":1}'],
  ])("auditValue(%j) is %j", (v, expected) => {
    expect(auditValue(v)).toBe(expected);
  });
});

describe("auditChange", () => {
  it("shows a change to an attribute's type or required flag", () => {
    const [a, b] = auditChange(
      [{ label: "IP", type: "text", required: false }],
      [{ label: "IP", type: "text", required: true }],
    );
    expect(a).toBe("IP (text)");
    expect(b).toBe("IP (text, required)");
  });

  it("falls back to the full values when the short texts read the same", () => {
    const [a, b] = auditChange([{ label: "IP", key: "ip" }], [{ label: "IP", key: "ipv4" }]);
    expect(a).not.toBe(b);
    expect(b).toContain("ipv4");
  });
});

describe("rowEvents", () => {
  const inc = { id: "INC-1", title: "Disk full", status: "New", tenantId: "T-1" };

  it("records an added and a removed row by name, in its tenant", () => {
    expect(rowEvents("incident", undefined, inc)).toEqual([
      {
        subject: "incident",
        subjectId: "INC-1",
        subjectName: "Disk full",
        tenantId: "T-1",
        action: "create",
        field: null,
        oldValue: null,
        newValue: "Disk full",
      },
    ]);
    expect(rowEvents("incident", inc, undefined)[0]).toMatchObject({
      action: "delete",
      oldValue: "Disk full",
      newValue: null,
    });
  });

  it("records one update per changed field, and nothing for an unchanged row", () => {
    const after = { ...inc, status: "Resolved", title: "Disk full on db-1" };
    expect(rowEvents("incident", inc, after).map((e) => [e.field, e.oldValue, e.newValue])).toEqual(
      [
        ["title", "Disk full", "Disk full on db-1"],
        ["status", "New", "Resolved"],
      ],
    );
    expect(rowEvents("incident", inc, { ...inc })).toEqual([]);
  });

  it("never records a secret, only that it changed", () => {
    const key: { id: string; name: string; token: string } = {
      id: "KEY-1",
      name: "Import",
      token: "cmdb_demo_old",
    };
    const [e] = rowEvents("apiKey", key, { ...key, token: "cmdb_demo_new" });
    expect(e).toMatchObject({
      field: "token",
      oldValue: "(hidden)",
      newValue: "(hidden, changed)",
    });
    expect(JSON.stringify(e)).not.toContain("cmdb_demo");
    const cred: { id: string; name: string; secret: string } = {
      id: "CRED-1",
      name: "SNMP",
      secret: "s3cret",
    };
    expect(JSON.stringify(rowEvents("credential", cred, { ...cred, secret: "n3w" }))).not.toMatch(
      /s3cret|n3w/,
    );
  });
});

describe("rowName and rowTenant", () => {
  it("names a row by its name, title, team, source or scope, else its id", () => {
    expect(rowName({ id: "1", name: "A" } as { id: string })).toBe("A");
    expect(rowName({ id: "1", title: "T" } as { id: string })).toBe("T");
    expect(rowName({ id: "1", team: "Ops" } as { id: string })).toBe("Ops");
    expect(rowName({ id: "BK-1" })).toBe("BK-1");
  });

  it("gives an event the row's tenant, a tenant its own id, and a user their single tenant", () => {
    expect(rowTenant({ id: "INC-1", tenantId: "T-2" } as { id: string }, "incident")).toBe("T-2");
    expect(rowTenant({ id: "T-1" }, "tenant")).toBe("T-1");
    const user = (allTenants: boolean, tenantIds: string[]) =>
      ({ id: "U-1", allTenants, tenantIds }) as { id: string };
    expect(rowTenant(user(false, ["T-1"]), "user")).toBe("T-1");
    expect(rowTenant(user(true, []), "user")).toBeUndefined();
    expect(rowTenant({ id: "ROLE-1" }, "role")).toBeUndefined();
  });
});

describe("auditVisible", () => {
  const only =
    (...caps: Capability[]) =>
    (c: Capability) =>
      caps.includes(c);

  it("names a real page for every kind, the one its link goes to", () => {
    const pages = new Set(Object.values(PAGES).map((p) => p.href));
    for (const subject of AUDIT_SUBJECTS) {
      expect(pages.has(SUBJECT_PAGE[subject])).toBe(true);
      const href = subjectHref({ subject, subjectId: "X-1", action: "update" });
      expect(href === SUBJECT_PAGE[subject] || href?.startsWith(SUBJECT_PAGE[subject])).toBe(true);
    }
  });

  it.each([
    "integration",
    "apiKey",
    "credential",
    "user",
    "role",
    "backup",
    "tenant",
    "haNode",
  ] as const)("keeps %s entries, about admin settings, to admins", (subject) => {
    expect(auditVisible({ subject }, only())).toBe(false);
    expect(auditVisible({ subject }, only("admin"))).toBe(true);
  });

  it.each(["scan", "precedence"] as const)("keeps %s entries to discovery roles", (subject) => {
    expect(auditVisible({ subject }, only("admin"))).toBe(false);
    expect(auditVisible({ subject }, only("discovery"))).toBe(true);
  });

  it.each(["ci", "incident", "change", "license", "workflow", "policy"] as const)(
    "shows %s entries to any role",
    (subject) => {
      expect(auditVisible({ subject }, only())).toBe(true);
    },
  );
});
