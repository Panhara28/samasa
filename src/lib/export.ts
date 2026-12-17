import Papa from "papaparse";

export function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Cell = string | number | boolean | null;

/** Prefix cells a spreadsheet would run as a formula (CSV injection). */
const safe = (v: Cell): Cell => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function downloadCsv(name: string, rows: Record<string, Cell>[]) {
  downloadFile(
    name,
    Papa.unparse(
      rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, safe(v)]))),
    ),
  );
}
