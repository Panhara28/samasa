import { canUseTenant } from "@/lib/tenancy";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { createEmpty } from "@/lib/mock/empty";
import { createSeed } from "@/lib/mock/seed";
import { IPV4 } from "@/lib/validation";
import type { User } from "@/types";
import { importSample } from "./import-sample";

const NOW = new Date("2026-06-15T12:00:00Z");
const parse = (csv: string) =>
  Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });

const user = (name: string, extra: Partial<User> = {}) =>
  ({
    name,
    email: `${name.replace(/\W/g, "").toLowerCase()}@example.com`,
    active: true,
    ...extra,
  }) as User;

describe("importSample", () => {
  it("has the sample columns and six rows", () => {
    const { data, errors, meta } = parse(importSample(createSeed(NOW).users));
    expect(errors).toEqual([]);
    expect(meta.fields).toEqual([
      "Hostname",
      "CI Type",
      "State",
      "Env",
      "Responsible",
      "Site",
      "IP",
    ]);
    expect(data).toHaveLength(6);
  });

  // The Guide tutorial for the import page names exactly these three.
  it("keeps its three deliberate errors: a missing name, an invalid IP and an unknown type", () => {
    const db = createSeed(NOW);
    const { data } = parse(importSample(db.users));
    const typeNames = new Set(db.ciTypes.map((t) => t.name.toLowerCase()));
    expect(data.filter((r) => r.Hostname === "")).toHaveLength(1);
    expect(data.filter((r) => !IPV4.test(r.IP)).map((r) => r.IP)).toEqual(["10.10.8.300"]);
    expect(
      data.filter((r) => !typeNames.has(r["CI Type"].toLowerCase())).map((r) => r["CI Type"]),
    ).toEqual(["Network Switch"]);
  });

  it("swaps sample people who aren't users for active users", () => {
    const db = createEmpty(NOW);
    const known = new Set(db.users.filter((u) => u.active).map((u) => u.name));
    for (const row of parse(importSample(db.users)).data) {
      expect(known.has(row.Responsible), row.Responsible).toBe(true);
    }
  });

  it("keeps a sample person who is a user", () => {
    const owners = parse(importSample([user("Dara Kim"), user("Someone Else")])).data.map(
      (r) => r.Responsible,
    );
    expect(owners).toContain("Dara Kim");
  });

  it("writes no formula and keeps columns when user names are hostile", () => {
    const users = [user('=HYPERLINK("http://evil.invalid","x")'), user("Kim, Dara")];
    const csv = importSample(users);
    for (const cell of Papa.parse<string[]>(csv, { skipEmptyLines: true }).data.flat()) {
      expect(cell, cell).not.toMatch(/^[=+\-@\t\r]/);
    }
    const { data, errors } = parse(csv);
    expect(errors).toEqual([]);
    const owners = new Set(data.map((r) => r.Responsible));
    expect(owners).toEqual(new Set([users[0].email, "Kim, Dara"]));
  });

  it("still builds when nobody is active", () => {
    expect(parse(importSample([user("Gone", { active: false })])).data).toHaveLength(6);
  });

  it("uses only people who work in the tenant the rows go to", () => {
    const db = createSeed(NOW);
    for (const tenantId of ["T-1", "T-2"]) {
      const fits = new Set(
        db.users.filter((u) => u.active && canUseTenant(u, tenantId)).map((u) => u.name),
      );
      for (const row of parse(importSample(db.users, tenantId)).data) {
        expect(fits.has(row.Responsible), `${row.Responsible} in ${tenantId}`).toBe(true);
      }
    }
  });
});
