import Papa from "papaparse";
import type { User } from "@/types";

export function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type Cell = string | number | boolean | null;

/**
 * Text a spreadsheet may run as a formula: it starts with a tab or carriage return, or its first
 * character after any whitespace (non-breaking and full-width spaces included) is = + - @ or the
 * full-width ＝ ＋ － ＠. Some apps trim leading spaces or fold full-width characters before parsing.
 */
const FORMULA_START = /^(?:[\t\r]|\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/;
export const isFormulaLike = (v: Cell): boolean => typeof v === "string" && FORMULA_START.test(v);

/**
 * How a downloadable file names a person: their name, unless the formula guard would change it, then
 * their email. The importer accepts both.
 */
export const personRef = (u: Pick<User, "name" | "email">) =>
  isFormulaLike(u.name) ? u.email : u.name;

/** Prefix cells a spreadsheet would run as a formula. */
const safe = (v: Cell): Cell => (isFormulaLike(v) ? `'${v}` : v);

/**
 * Undo the guard on a value read back from one of our files: drop one leading `'` when what follows
 * is formula-like, so exporting and re-importing gives back the same value. Any other `'` is the
 * user's own and stays.
 */
export const unguard = (v: string): string =>
  v.startsWith("'") && isFormulaLike(v.slice(1)) ? v.slice(1) : v;

/**
 * Build CSV text from rows. The first row's keys are the header. Every value and header cell goes
 * through the formula guard, and PapaParse quotes commas, quotes and line breaks.
 * Build every CSV that people download with this, never by joining strings.
 */
export function toCsv(rows: Record<string, Cell>[]): string {
  return Papa.unparse(
    rows.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [safe(k) as string, safe(v)])),
    ),
  );
}

export function downloadCsv(name: string, rows: Record<string, Cell>[]) {
  downloadFile(name, toCsv(rows));
}
