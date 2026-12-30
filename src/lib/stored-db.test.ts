import { describe, expect, it } from "vitest";
import { createEmpty } from "@/lib/mock/empty";
import { createSeed } from "@/lib/mock/seed";
import { COLLECTIONS, usableStored } from "./stored-db";

describe("usableStored", () => {
  it("lists every collection of the database", () => {
    expect([...COLLECTIONS].sort()).toEqual(Object.keys(createSeed()).sort());
  });

  it("accepts the demo data and the empty first-day system", () => {
    expect(usableStored({ db: createSeed() })).toBe(true);
    expect(usableStored({ db: createEmpty() })).toBe(true);
  });

  it.each([
    ["nothing", null],
    ["a string", "oops"],
    ["no db", { other: 1 }],
    ["db not an object", { db: [] }],
  ])("refuses %s", (_, value) => {
    expect(usableStored(value)).toBe(false);
  });

  it("refuses a copy missing a collection", () => {
    const db: Partial<ReturnType<typeof createSeed>> = createSeed();
    delete db.cis;
    expect(usableStored({ db })).toBe(false);
  });

  it("refuses a collection that isn't a list of rows with ids", () => {
    expect(usableStored({ db: { ...createSeed(), cis: "broken" } })).toBe(false);
    expect(usableStored({ db: { ...createSeed(), cis: [{ name: "no id" }] } })).toBe(false);
    expect(usableStored({ db: { ...createSeed(), cis: [null] } })).toBe(false);
  });

  it("refuses a copy with no user or role to sign in as", () => {
    expect(usableStored({ db: { ...createSeed(), users: [] } })).toBe(false);
    expect(usableStored({ db: { ...createSeed(), roles: [] } })).toBe(false);
  });
});
