import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { canOnCi, type Actor } from "./rbac";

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
