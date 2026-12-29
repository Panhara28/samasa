import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { addsFormulaOnlyPerson, formulaOnlyPerson } from "./validation";

describe("formulaOnlyPerson", () => {
  it.each([
    ["=cmd", "=cmd@x.io", true],
    ["+Sokha", "@sokha.io", true],
    ["-Dara", "dara@example.com", false], // exports fall back to the email
    ["Dara", "-dara@example.com", false],
    ["Dara Kim", "dara@example.com", false],
  ])("%j / %j is %s", (name, email, expected) => {
    expect(formulaOnlyPerson({ name, email })).toBe(expected);
  });
});

describe("addsFormulaOnlyPerson", () => {
  const db = createSeed(new Date("2026-06-15T12:00:00Z"));
  const bad = { ...db.users[3], id: "U-NEW", name: "=1+1", email: "+1@x.io" };

  it("refuses a new user whose name and email both look like formulas", () => {
    expect(addsFormulaOnlyPerson(db, { users: [...db.users, bad] })).toBe(true);
  });

  it("refuses turning an existing user into one", () => {
    const users = db.users.map((u, i) => (i === 3 ? { ...u, name: "=x", email: "@x.io" } : u));
    expect(addsFormulaOnlyPerson(db, { users })).toBe(true);
  });

  it("lets an old row like that be edited in other ways, and leaves other writes alone", () => {
    const old = { ...db, users: [...db.users, bad] };
    const users = old.users.map((u) => (u.id === "U-NEW" ? { ...u, active: false } : u));
    expect(addsFormulaOnlyPerson(old, { users })).toBe(false);
    expect(addsFormulaOnlyPerson(db, { incidents: db.incidents })).toBe(false);
  });
});
