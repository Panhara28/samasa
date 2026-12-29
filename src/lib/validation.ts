import { isFormulaLike } from "@/lib/export";
import type { Database, User } from "@/types";

/** A dotted IPv4 address, each part 0-255. */
export const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/**
 * A person whose name and email both look like spreadsheet formulas. Exports guard both, so no file
 * could name them in a way the importer finds again: we don't allow such a user.
 */
export const formulaOnlyPerson = (u: Pick<User, "name" | "email">): boolean =>
  isFormulaLike(u.name) && isFormulaLike(u.email);

/**
 * Does a write add a formula-only person, or make one? Rows left as they were are not checked, so an
 * old row doesn't block unrelated edits.
 */
export function addsFormulaOnlyPerson(db: Database, changes: Partial<Database>): boolean {
  if (!changes.users) return false;
  return changes.users.some((u) => {
    if (!formulaOnlyPerson(u)) return false;
    const was = db.users.find((x) => x.id === u.id);
    return !was || was.name !== u.name || was.email !== u.email;
  });
}
