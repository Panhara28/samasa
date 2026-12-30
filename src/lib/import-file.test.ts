import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { cell, fileRefusal, MAX_FILE_BYTES, MAX_ROWS, type RawRow } from "./import-file";

describe("fileRefusal", () => {
  it("accepts CSV and Excel files up to the size limit", () => {
    expect(fileRefusal({ name: "cis.csv", size: 10 })).toBeNull();
    expect(fileRefusal({ name: "CIs.XLSX", size: MAX_FILE_BYTES })).toBeNull();
    expect(fileRefusal({ name: "old.xls", size: 1 })).toBeNull();
  });
  it("refuses other file types", () => {
    expect(fileRefusal({ name: "cis.json", size: 10 })).toMatch(/\.csv, \.xlsx or \.xls/);
    expect(fileRefusal({ name: "csv", size: 10 })).toMatch(/\.csv, \.xlsx or \.xls/);
  });
  it("refuses a file over the limit before it is read", () => {
    expect(fileRefusal({ name: "big.csv", size: MAX_FILE_BYTES + 1 })).toMatch(/over 10 MB/);
  });
});

describe("cell", () => {
  it("reads a column the row has", () => {
    expect(cell({ Name: "web-01" }, "Name")).toBe("web-01");
  });
  it("gives an empty value for no column, or a column the row lacks", () => {
    expect(cell({ Name: "web-01" }, "")).toBe("");
    expect(cell({ Name: "web-01" }, "IP")).toBe("");
  });
  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "never reads the built-in %s",
    (column) => {
      expect(cell({ Name: "web-01" }, column)).toBe("");
    },
  );
  it("reads a real column even when it is named like a built-in", () => {
    const [row] = Papa.parse<RawRow>("constructor,Name\nyes,web-01", { header: true }).data;
    expect(cell(row, "constructor")).toBe("yes");
    expect(cell(row, "Name")).toBe("web-01");
  });
  it("copes with a short row under a built-in-named header (used to crash the page)", () => {
    const [row] = Papa.parse<RawRow>("Name,constructor\nweb-01", { header: true }).data;
    expect(() => cell(row, "constructor").trim()).not.toThrow();
  });
});

describe("row limit", () => {
  it("parses only one row past the limit", () => {
    const csv = "Name\n" + Array.from({ length: MAX_ROWS + 50 }, (_, i) => `ci-${i}`).join("\n");
    const rows = Papa.parse<RawRow>(csv, { header: true, preview: MAX_ROWS + 1 }).data;
    expect(rows).toHaveLength(MAX_ROWS + 1);
  });
});
