/** Limits and safe reads for an imported CSV or Excel file, before any row is checked. */

/** Rows an import uses; the rest of the file is ignored. */
export const MAX_ROWS = 2000;
/** Larger files are refused before they are read, so a huge file can't freeze the tab. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type RawRow = Record<string, string>;

/** Why this file can't be imported, or null. */
export function fileRefusal(file: { name: string; size: number }): string | null {
  if (!/\.(csv|xlsx|xls)$/i.test(file.name)) return "Use a .csv, .xlsx or .xls file.";
  if (file.size > MAX_FILE_BYTES)
    return `That file is over ${MAX_FILE_BYTES / 1024 / 1024} MB. Split it into smaller files.`;
  return null;
}

/**
 * One cell of a parsed row, by column name. Only the row's own columns count, so a header such as
 * "constructor" or "__proto__" never reads something built into every object.
 */
export function cell(row: RawRow, column: string): string {
  return column && Object.hasOwn(row, column) ? String(row[column] ?? "") : "";
}
