import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import type { CI, CIType, Relationship } from "@/types";
import {
  analyseImpact,
  changeStepRefusal,
  completeness,
  cvssLabel,
  isStale,
  missingFields,
  riskLabel,
  STALE_DAYS,
  walk,
  dateFieldValue,
} from "./domain";

const db = createSeed(new Date("2026-01-01T00:00:00Z"));

const serverType: CIType = {
  id: "t-server",
  name: "Server",
  icon: "server",
  category: "Hardware",
  description: "",
  attributes: [{ key: "cpu", label: "CPU", type: "text", required: false }],
};

function makeCi(overrides: Partial<CI> = {}): CI {
  return {
    ...db.cis[0],
    id: "ci-test",
    typeId: serverType.id,
    ownerId: "u1",
    location: "DC1",
    ipAddress: "10.0.0.1",
    purchaseDate: "2025-01-01",
    warrantyExpiry: "2028-01-01",
    attributes: { cpu: "8 cores" },
    ...overrides,
  };
}

const rel = (id: string, sourceId: string, targetId: string): Relationship => ({
  id,
  sourceId,
  targetId,
  type: "depends_on",
  tenantId: "t1",
});

describe("missingFields / completeness", () => {
  it("is 100% when every base field and attribute is filled", () => {
    const ci = makeCi();
    expect(missingFields(ci, serverType)).toEqual([]);
    expect(completeness(ci, serverType)).toBe(100);
  });

  it("lists missing base fields and attributes by label", () => {
    const ci = makeCi({ ownerId: null, ipAddress: "", attributes: {} });
    expect(missingFields(ci, serverType)).toEqual(["Owner", "IP address", "CPU"]);
    expect(completeness(ci, serverType)).toBe(50);
  });

  it("does not require an IP address for licenses", () => {
    const license = { ...serverType, category: "License", attributes: [] } as CIType;
    expect(missingFields(makeCi({ ipAddress: "" }), license)).not.toContain("IP address");
  });
});

describe("isStale", () => {
  const NOW = new Date("2026-06-15T12:00:00Z");
  const DAY = 24 * 60 * 60 * 1000;
  const seenAgo = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is false for a CI seen recently", () => {
    expect(isStale(makeCi({ status: "Active", lastSeen: seenAgo(DAY) }))).toBe(false);
  });

  it("becomes true only after more than STALE_DAYS full days", () => {
    expect(isStale(makeCi({ status: "Active", lastSeen: seenAgo(STALE_DAYS * DAY) }))).toBe(false);
    expect(
      isStale(makeCi({ status: "Active", lastSeen: seenAgo((STALE_DAYS + 1) * DAY - 1) })),
    ).toBe(false);
    expect(isStale(makeCi({ status: "Active", lastSeen: seenAgo((STALE_DAYS + 1) * DAY) }))).toBe(
      true,
    );
  });

  it("applies to CIs in maintenance", () => {
    expect(isStale(makeCi({ status: "In Maintenance", lastSeen: seenAgo(90 * DAY) }))).toBe(true);
  });

  it.each(["Retired", "Planned"] as const)("is never true for %s CIs", (status) => {
    expect(isStale(makeCi({ status, lastSeen: seenAgo(365 * DAY) }))).toBe(false);
  });
});

describe("walk", () => {
  // app -> db -> storage
  const rels = [rel("r1", "app", "db"), rel("r2", "db", "storage")];

  it("finds what a CI depends on (downstream)", () => {
    expect(walk(["app"], rels, "downstream", 5).map((n) => [n.id, n.depth])).toEqual([
      ["db", 1],
      ["storage", 2],
    ]);
  });

  it("finds what depends on a CI (upstream)", () => {
    expect(walk(["storage"], rels, "upstream", 5).map((n) => n.id)).toEqual(["db", "app"]);
  });

  it("stops at maxDepth and does not loop on cycles", () => {
    const cyclic = [...rels, rel("r3", "storage", "app")];
    expect(walk(["app"], cyclic, "downstream", 1).map((n) => n.id)).toEqual(["db"]);
    expect(walk(["app"], cyclic, "both", 10)).toHaveLength(2);
  });
});

describe("analyseImpact", () => {
  it("scores zero when no CI is selected", () => {
    expect(analyseImpact([], db.cis, db.relationships, db.services, "Emergency").riskScore).toBe(0);
  });

  it("keeps the risk score within 0-100 on the seed data", () => {
    for (const ci of db.cis.slice(0, 25)) {
      const { riskScore } = analyseImpact(
        [ci.id],
        db.cis,
        db.relationships,
        db.services,
        "Emergency",
      );
      expect(riskScore).toBeGreaterThanOrEqual(0);
      expect(riskScore).toBeLessThanOrEqual(100);
    }
  });
});

describe("labels", () => {
  it.each([
    [70, "High"],
    [40, "Medium"],
    [39, "Low"],
  ])("riskLabel(%i) = %s", (score, label) => expect(riskLabel(score)).toBe(label));

  it.each([
    [9, "Critical"],
    [7, "High"],
    [4, "Medium"],
    [3.9, "Low"],
  ])("cvssLabel(%f) = %s", (score, label) => expect(cvssLabel(score)).toBe(label));
});

describe("changeStepRefusal", () => {
  const pending = { state: "Pending" as const, requesterId: "U-04" };
  it("lets someone else approve or reject a pending change", () => {
    expect(changeStepRefusal(pending, "Approved", "U-02")).toBeNull();
    expect(changeStepRefusal(pending, "Rejected", "U-02")).toBeNull();
  });
  it("refuses the requester deciding their own change", () => {
    expect(changeStepRefusal(pending, "Approved", "U-04")).toMatch(/your own change/);
    expect(changeStepRefusal(pending, "Rejected", "U-04")).toMatch(/your own change/);
  });
  it("lets an approved change be implemented, by anyone allowed, the requester included", () => {
    expect(changeStepRefusal({ ...pending, state: "Approved" }, "Implemented", "U-04")).toBeNull();
  });
  it.each([
    ["Rejected", "Approved"],
    ["Approved", "Rejected"],
    ["Approved", "Pending"],
    ["Pending", "Implemented"],
    ["Implemented", "Approved"],
    ["Pending", "Pending"],
  ] as const)("refuses %s -> %s", (from, to) => {
    expect(changeStepRefusal({ ...pending, state: from }, to, "U-02")).toMatch(/can't become/);
  });
});

describe("dateFieldValue", () => {
  const stored = "2020-08-13T08:36:09.627Z";

  it("keeps the stored value, time included, when the day is unchanged", () => {
    expect(dateFieldValue("2020-08-13", stored)).toBe(stored);
  });

  it("stores a changed or new day as midnight UTC", () => {
    expect(dateFieldValue("2020-08-14", stored)).toBe("2020-08-14T00:00:00.000Z");
    expect(dateFieldValue("2021-01-02", null)).toBe("2021-01-02T00:00:00.000Z");
  });

  it("clears the date when the field is empty", () => {
    expect(dateFieldValue("", stored)).toBeNull();
  });
});
