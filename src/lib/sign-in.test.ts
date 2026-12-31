import { describe, expect, it } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { signedInUser, signInChoices } from "./sign-in";

const { users } = createSeed(new Date("2026-06-15T12:00:00Z"));

describe("signedInUser", () => {
  it("finds the user the session names", () => {
    expect(signedInUser(users, "U-03")?.id).toBe("U-03");
  });

  it("is null for someone the data no longer has, instead of the first user", () => {
    expect(signedInUser(users, "U-GONE")).toBeNull();
    expect(signedInUser([], "U-01")).toBeNull();
  });
});

describe("signInChoices", () => {
  it("offers only active users, sorted by name", () => {
    const names = signInChoices(users).map((u) => u.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(signInChoices(users).every((u) => u.active)).toBe(true);
    expect(names.length).toBe(users.filter((u) => u.active).length);
  });
});
