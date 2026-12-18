import Papa from "papaparse";

export function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type Cell = string | number | boolean | null;

/** True for text a spreadsheet would run as a formula (CSV injection). */
export const isFormulaLike = (v: Cell): boolean => typeof v === "string" && /^[=+\-@\t\r]/.test(v);

/** Prefix cells a spreadsheet would run as a formula. */
const safe = (v: Cell): Cell => (isFormulaLike(v) ? `'${v}` : v);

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
