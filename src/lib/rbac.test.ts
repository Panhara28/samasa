import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { canChangeSavedView, canOnCi, canOnLicense, type Actor } from "./rbac";

const db = createSeed(new Date("2026-01-01T00:00:00Z"));
const role = (id: string) => db.roles.find((r) => r.id === id)!;
const user = db.users[0];
const typeId = db.ciTypes[0].id;

describe("canOnCi", () => {
  it("lets an admin do everything", () => {
    const admin: Actor = { user, role: role("admin") };
    for (const action of ["view", "create", "edit", "delete"] as const) {
      expect(canOnCi(admin, action, typeId)).toBe(true);
    }
  });

  it("limits a CI Owner to editing their own CIs", () => {
    const owner: Actor = { user, role: role("owner") };
    expect(canOnCi(owner, "edit", typeId, { ownerId: user.id })).toBe(true);
    expect(canOnCi(owner, "edit", typeId, { ownerId: "someone-else" })).toBe(false);
    expect(canOnCi(owner, "view", typeId, { ownerId: "someone-else" })).toBe(true);
    expect(canOnCi(owner, "delete", typeId, { ownerId: user.id })).toBe(false);
  });

  it("never lets Read-only change anything", () => {
    const readonly: Actor = { user, role: role("readonly") };
    expect(canOnCi(readonly, "edit", typeId)).toBe(false);
    expect(canOnCi(readonly, "create", typeId)).toBe(false);
  });
});

describe("canOnLicense", () => {
  const owner: Actor = { user, role: role("owner") };
  const manager: Actor = { user, role: role("manager") };
  const cis = [
    { id: "A", ownerId: user.id },
    { id: "B", ownerId: user.id },
    { id: "C", ownerId: "someone-else" },
  ];

  it("lets a role limited to its own CIs touch a license only of its own CIs", () => {
    expect(canOnLicense(owner, "edit", { ciIds: ["A", "B"] }, cis)).toBe(true);
    expect(canOnLicense(owner, "edit", { ciIds: ["A", "C"] }, cis)).toBe(false);
    expect(canOnLicense(owner, "edit", { ciIds: [] }, cis)).toBe(false);
    expect(canOnLicense(owner, "edit", { ciIds: ["gone"] }, cis)).toBe(false);
    expect(canOnLicense(owner, "view", { ciIds: ["C"] }, cis)).toBe(true);
  });

  it("leaves other roles to their license permission", () => {
    expect(canOnLicense(manager, "edit", { ciIds: ["C"] }, cis)).toBe(
      canOnCi(manager, "edit", "license-ci"),
    );
    expect(canOnLicense(manager, "edit", { ciIds: [] }, cis)).toBe(
      canOnCi(manager, "edit", "license-ci"),
    );
  });
});

describe("canChangeSavedView", () => {
  const limited = { ...user, id: "L", allTenants: false, tenantIds: ["T-1"] };
  const me: Actor = { user: limited, role: role("readonly") };
  const admin: Actor = { user, role: role("admin") };
  const auditor: Actor = { user: { ...user, id: "A" }, role: role("auditor") };
  const mine = { ownerId: "L", tenantId: "T-1" };
  const theirs = { ownerId: "X", tenantId: "T-1" };
  const shared = { ownerId: user.id };

  it("lets anyone save a view of their own, in a tenant", () => {
    expect(canChangeSavedView(me, undefined, mine)).toBe(true);
    expect(canChangeSavedView(me, undefined, theirs)).toBe(false);
  });

  it("keeps views with no tenant to users of every tenant", () => {
    expect(canChangeSavedView(me, undefined, { ownerId: "L" })).toBe(false);
    expect(canChangeSavedView(me, mine, { ownerId: "L" })).toBe(false);
    expect(canChangeSavedView(me, shared, undefined)).toBe(false);
    expect(canChangeSavedView(admin, undefined, shared)).toBe(true);
  });

  it("refuses an empty tenant", () => {
    expect(canChangeSavedView(admin, undefined, { ownerId: user.id, tenantId: "" })).toBe(false);
  });

  it("lets only the owner or an admin change or remove a view, and keeps its owner", () => {
    expect(canChangeSavedView(me, mine, { ...mine, tenantId: "T-2" })).toBe(true);
    expect(canChangeSavedView(me, mine, undefined)).toBe(true);
    expect(canChangeSavedView(me, theirs, undefined)).toBe(false);
    expect(canChangeSavedView(me, mine, { ...mine, ownerId: "X" })).toBe(false);
    expect(canChangeSavedView(auditor, theirs, undefined)).toBe(false);
    expect(canChangeSavedView(admin, theirs, undefined)).toBe(true);
    expect(canChangeSavedView(admin, theirs, { ...theirs, ownerId: user.id })).toBe(false);
  });
});
