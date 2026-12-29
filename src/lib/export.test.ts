import Papa from "papaparse";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadCsv, downloadFile, isFormulaLike, personRef, toCsv, unguard } from "./export";

// The tests run in Node, so stand in for the browser parts: a link element and object URLs.
let link: { href: string; download: string; click: ReturnType<typeof vi.fn> };
let blobs: Blob[];

beforeEach(() => {
  vi.useFakeTimers();
  blobs = [];
  link = { href: "", download: "", click: vi.fn() };
  vi.stubGlobal("document", { createElement: vi.fn(() => link) });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return `blob:test/${blobs.length}`;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("downloadFile", () => {
  it("downloads the content under the given name, as CSV by default", async () => {
    downloadFile("cis.csv", "a,b\n1,2");
    expect(document.createElement).toHaveBeenCalledWith("a");
    expect(link.download).toBe("cis.csv");
    expect(link.href).toBe("blob:test/1");
    expect(link.click).toHaveBeenCalledOnce();
    expect(blobs[0].type).toBe("text/csv;charset=utf-8");
    expect(await blobs[0].text()).toBe("a,b\n1,2");
  });

  it("uses the type it is given", () => {
    downloadFile("report.json", "{}", "application/json");
    expect(blobs[0].type).toBe("application/json");
  });

  it("frees the object URL after a second, not before", () => {
    downloadFile("cis.csv", "x");
    vi.advanceTimersByTime(999);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test/1");
  });
});

describe("downloadCsv", () => {
  /** Runs downloadCsv and reads the file back as rows. */
  async function exported(rows: Parameters<typeof downloadCsv>[1]) {
    downloadCsv("cis.csv", rows);
    const text = await blobs[0].text();
    return Papa.parse<Record<string, string>>(text, { header: true }).data;
  }

  it("writes one row per record, with the keys as the header", async () => {
    const rows = await exported([
      { name: "web-01", ip: "10.0.0.1" },
      { name: "db-01", ip: "10.0.0.2" },
    ]);
    expect(rows).toEqual([
      { name: "web-01", ip: "10.0.0.1" },
      { name: "db-01", ip: "10.0.0.2" },
    ]);
  });

  it("keeps commas, quotes and line breaks inside a cell", async () => {
    const note = 'Rack 4, "top" shelf\nsecond line';
    expect((await exported([{ note }]))[0].note).toBe(note);
  });

  // CSV injection: a spreadsheet runs a cell that starts with these characters as a formula.
  it.each(["=", "+", "-", "@", "\t", "\r"])(
    "neutralizes a text cell starting with %j by prefixing a quote",
    async (start) => {
      const value = `${start}HYPERLINK("http://evil.invalid","x")`;
      expect((await exported([{ name: value }]))[0].name).toBe(`'${value}`);
    },
  );

  it("guards every cell, not just the first row or column", async () => {
    const rows = await exported([
      { name: "web-01", owner: "Ana", note: "ok" },
      { name: "db-01", owner: "Bo", note: "fine" },
      { name: "fw-01", owner: "=evil()", note: "@SUM(A1)" },
    ]);
    expect(rows[2]).toEqual({ name: "fw-01", owner: "'=evil()", note: "'@SUM(A1)" });
    expect(rows.slice(0, 2).map((r) => r.owner)).toEqual(["Ana", "Bo"]);
  });

  // Intended trade-off (OWASP): text that merely looks like a formula is prefixed too.
  it("also prefixes harmless text that starts with + or -, such as phone numbers", async () => {
    const rows = await exported([{ phone: "+855 12 345 678" }, { phone: "-5" }]);
    expect(rows.map((r) => r.phone)).toEqual(["'+855 12 345 678", "'-5"]);
  });

  it("leaves safe text alone, including formula characters later in the text", async () => {
    const values = ["web-01", "a=b", "x-y", "user@example.com", "'quoted"];
    const rows = await exported(values.map((name) => ({ name })));
    expect(rows.map((r) => r.name)).toEqual(values);
  });

  it("leaves numbers, booleans and empty values alone, even negative numbers", async () => {
    downloadCsv("cis.csv", [{ score: -5, ok: true, owner: null, count: 0 }]);
    expect(await blobs[0].text()).toBe("score,ok,owner,count\r\n-5,true,,0");
  });

  it("writes the same text as toCsv", async () => {
    const rows = [{ name: "=x", n: 1 }];
    downloadCsv("cis.csv", rows);
    expect(await blobs[0].text()).toBe(toCsv(rows));
  });
});

describe("toCsv", () => {
  it("guards header cells too, not only values", () => {
    const [header] = Papa.parse<string[]>(toCsv([{ "=cmd()": "x", name: "y" }])).data;
    expect(header).toEqual(["'=cmd()", "name"]);
  });

  it("guards full-width and space-led formulas in the file", () => {
    const csv = toCsv([{ name: '\uFF1DHYPERLINK("x")', note: " =1+1" }]);
    expect(csv.split("\r\n")[1]).toBe(`"'\uFF1DHYPERLINK(""x"")",' =1+1`);
  });

  it("returns an empty string for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("isFormulaLike", () => {
  it.each([
    ["=1+1", true],
    ["+855", true],
    ["-x", true],
    ["@a", true],
    ["\tx", true],
    ["\rx", true],
    // full-width signs, and signs after leading whitespace
    ["\uFF1DSUM(1)", true],
    ["\uFF0B855", true],
    ["\uFF0Dx", true],
    ["\uFF20a", true],
    [" =SUM(1)", true],
    ["   +855", true],
    ["\n=1", true],
    ["\u00A0=1", true],
    ["\u3000\uFF1D1", true],
    ["a=1", false],
    [" a=1", false],
    ["   ", false],
    ["Phnom Penh DC1", false],
    ["", false],
    [-5, false],
    [null, false],
    [true, false],
  ] as const)("isFormulaLike(%j) is %s", (value, expected) => {
    expect(isFormulaLike(value)).toBe(expected);
  });
});

describe("personRef", () => {
  it("uses the name, or the email when the name looks like a formula", () => {
    expect(personRef({ name: "Ana", email: "ana@example.com" })).toBe("Ana");
    expect(personRef({ name: "+Ana", email: "ana@example.com" })).toBe("ana@example.com");
  });
});

describe("unguard", () => {
  it.each([
    ["'-edge-01", "-edge-01"],
    ["'=SUM(1)", "=SUM(1)"],
    ["'＝HYPERLINK(1)", "＝HYPERLINK(1)"],
    ["' =1", " =1"],
    ["'O'Brien", "'O'Brien"], // a quote of the user's own
    ["'quoted'", "'quoted'"],
    ["plain", "plain"],
    ["''=1", "'=1"], // the export guarded a value that was already '=1
    ["''x", "''x"], // nothing formula-like after the quotes, so none of them is ours
  ])("unguard(%j) is %j", (value, expected) => {
    expect(unguard(value)).toBe(expected);
  });

  it("gives back every value toCsv guarded", () => {
    for (const v of [
      "-edge-01",
      "=1+1",
      "+855",
      "@sum",
      "＝x",
      " =1",
      "\t=1",
      "plain",
      "'already",
      "'=x",
      "''=x",
      "'-1",
    ]) {
      const cell = toCsv([{ v }]).split("\r\n")[1] ?? toCsv([{ v }]).split("\n")[1];
      const read = cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell;
      expect(unguard(read), JSON.stringify(v)).toBe(v);
    }
  });
});
