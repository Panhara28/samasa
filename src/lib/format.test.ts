import { describe, expect, it } from "vitest";
import { fmtDate, fmtValue } from "./format";

describe("fmtValue", () => {
  it("shows timestamps as dates", () => {
    const iso = "2020-08-13T08:36:09.627Z";
    expect(fmtValue(iso)).toBe(fmtDate(iso));
    expect(fmtValue("2024-03-11T00:00:00.000Z")).toBe(fmtDate("2024-03-11T00:00:00.000Z"));
  });

  it("leaves other values alone", () => {
    for (const v of ["Phnom Penh DC2", "2020-08-13", "10.0.0.1", "SN-2020-08-13T"])
      expect(fmtValue(v)).toBe(v);
  });
});
