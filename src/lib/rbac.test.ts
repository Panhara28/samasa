import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { canOnCi, canOnLicense, type Actor } from "./rbac";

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
