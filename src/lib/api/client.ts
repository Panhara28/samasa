import { useDb, useLoadStatus } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { AuditEvent, AuditSubject, CollectionKey, Database } from "@/types";
import { rowEvents } from "@/lib/audit";
import type { Actor } from "@/lib/rbac";
import { ALL_TENANTS, personOutside, SHARED_DATA, tenantOutside } from "@/lib/tenancy";
import { addsFormulaOnlyPerson } from "@/lib/validation";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Simulated network: 300-800 ms of latency and, when enabled in Settings, a 25% failure rate. */
async function network(): Promise<void> {
  const { latency, simulateErrors } = useSession.getState();
  if (latency) await sleep(300 + Math.random() * 500);
  if (simulateErrors && Math.random() < 0.25)
    throw new ApiError("The server did not respond. Try again.", 503);
}

export const getDb = () => useDb.getState().db;

/** The signed-in user and role as `db` has them. Checks inside a write pass the data it runs on. */
export function actorIn(db: Database): Actor {
  const user = db.users.find((u) => u.id === useSession.getState().userId) ?? db.users[0];
  const role = db.roles.find((r) => r.id === user.roleId) ?? db.roles[0];
  return { user, role };
}

export const getActor = (): Actor => actorIn(getDb());

/** Load a collection. Replace the body with `fetch("/api/<key>")` when a backend exists. */
export async function loadCollection(key: CollectionKey): Promise<void> {
  const mark = (s: "loading" | "success" | "error") =>
    useLoadStatus.setState((prev) => ({ status: { ...prev.status, [key]: s } }));
  mark("loading");
  try {
    await network();
    mark("success");
  } catch {
    mark("error");
  }
}

type Row = { id: string };
type Apply = (db: Database) => Partial<Database>;

/**
 * A write in flight. `used` keeps the ids and times it generated, so running it again (a replay)
 * gives its rows the same ids instead of new ones.
 */
interface Write {
  apply: Apply;
  used: Map<string, string[]>;
  ok: boolean;
  /** Set when a replay dropped this write because its permission check now says no. */
  refused?: ApiError;
}

/** Writes since the oldest one still waiting for the server, oldest first. */
let writes: Write[] = [];
/** The data before the oldest write in `writes`. */
let base: Database | null = null;
/** The data mutate() last put in the store, to notice changes made some other way. */
let lastSet: Database | null = null;
/** The write running now, while it runs. */
let running: { write: Write; seen: Map<string, number> } | null = null;

const setDb = (db: Database) => {
  lastSet = db;
  useDb.setState({ db });
};

/** Run a write on `db`, reusing the ids and times it generated the first time it ran. */
function run(write: Write, db: Database): Database {
  running = { write, seen: new Map() };
  try {
    const changes = write.apply(db);
    // Every write stays inside the tenants of the user who makes it, as a server would check.
    // Nobody signed in that the data knows: refuse rather than fall back to the first user.
    if (!db.users.some((u) => u.id === useSession.getState().userId))
      throw new ApiError("Sign in again to save changes.", 401);
    const { user } = actorIn(db);
    const outside = tenantOutside(user, db, changes);
    if (outside === SHARED_DATA)
      throw new ApiError(
        `${user.name} cannot change shared data. Only users who work in every tenant can.`,
        403,
      );
    if (outside) {
      const name =
        outside === ALL_TENANTS
          ? "every tenant"
          : (db.tenants.find((t) => t.id === outside)?.name ?? outside);
      throw new ApiError(`${user.name} cannot change data of ${name}.`, 403);
    }
    if (personOutside(db, changes))
      throw new ApiError(
        "That person does not work in this tenant, so it can't be given to them.",
        403,
      );
    if (addsFormulaOnlyPerson(db, changes))
      throw new ApiError(
        "A user's name or email must not start with = + - or @, so exported files can name them.",
        422,
      );
    return { ...db, ...changes };
  } finally {
    running = null;
  }
}

/**
 * A generated value that stays the same when the write that asked for it is replayed. Values are reused
 * in call order per key, so a replay that takes another branch may give an id to a different row; ids
 * stay unique either way.
 */
function stable(key: string, make: () => string): string {
  if (!running) return make();
  const { write, seen } = running;
  const list = write.used.get(key) ?? [];
  const i = seen.get(key) ?? 0;
  seen.set(key, i + 1);
  if (i < list.length) return list[i];
  const value = make();
  write.used.set(key, [...list, value]);
  return value;
}

/**
 * Undo a failed write by rows, for when the data was replaced outside mutate() while it was pending
 * (loading saved data, starting empty), so a replay has no base: puts back the rows it touched.
 */
function rollback<K extends CollectionKey>(key: K, before: Database, after: Database) {
  const old = new Map((before[key] as Row[]).map((x) => [x.id, x]));
  const next = new Map((after[key] as Row[]).map((x) => [x.id, x]));
  const current = getDb()[key] as Row[];
  const kept = current
    .filter((x) => old.has(x.id) || !next.has(x.id))
    .map((x) => (old.get(x.id) !== next.get(x.id) ? (old.get(x.id) ?? x) : x));
  const present = new Set(kept.map((x) => x.id));
  const removed = (before[key] as Row[]).filter((x) => !next.has(x.id) && !present.has(x.id));
  setDb({ ...getDb(), [key]: [...removed, ...kept] });
}

type UndoneListener = (reasons: ApiError[]) => void;
const undoneListeners = new Set<UndoneListener>();

/**
 * Hear about writes that had already reported success and were then undone by a replay: an earlier
 * write they relied on (say, a permission grant) failed, so their own check now says no. The
 * listener gets each one's reason. Returns a function that stops listening.
 */
export function onWritesUndone(listener: UndoneListener): () => void {
  undoneListeners.add(listener);
  return () => undoneListeners.delete(listener);
}

/**
 * Optimistic write: applied at once, confirmed after the simulated round trip, undone on failure.
 *
 * Writes made while another is pending build on its optimistic data. So a failure doesn't patch rows
 * back: it rebuilds the data from before the oldest pending write and runs every other write again, in
 * order, without the failed one. Each write then sees data the server would have, and nothing the
 * failed write did survives, not even inside nested objects such as a role's permissions.
 */
export async function mutate(apply: Apply): Promise<void> {
  const before = getDb();
  if (before !== lastSet) writes = []; // replaced some other way: earlier writes no longer apply
  if (!writes.length) base = before;
  const write: Write = { apply, used: new Map(), ok: false };
  const after = run(write, before);
  writes.push(write);
  setDb(after);
  try {
    await network();
    if (write.refused) throw write.refused;
    write.ok = true;
  } catch (error) {
    // Dropped by a replay: it is no longer in the data, so report why and change nothing.
    if (write.refused) throw write.refused;
    const rest = writes.filter((w) => w !== write);
    let replayed: Database | null = null;
    let undone: ApiError[] = [];
    if (writes.includes(write) && getDb() === lastSet && base) {
      const refused = new Map<Write, ApiError>();
      try {
        replayed = rest.reduce((db, w) => {
          try {
            return run(w, db);
          } catch (e) {
            // A check inside the write said no (permission, 403, or a value rule, 422), now that the
            // failed write is gone: drop it, as the server would have.
            if (e instanceof ApiError && (e.status === 403 || e.status === 422)) {
              refused.set(w, e);
              return db;
            }
            throw e;
          }
        }, base);
      } catch {
        replayed = null; // a write that can't run again: undo by rows instead
      }
      if (replayed) {
        // Only now: if the replay gave up, these writes were never dropped.
        for (const [w, e] of refused) w.refused = e;
        writes = rest.filter((w) => !refused.has(w));
        // Those still waiting reject with the 403 themselves; these had already reported success.
        undone = [...refused].filter(([w]) => w.ok).map(([, e]) => e);
      }
    }
    if (replayed) {
      setDb(replayed);
      for (const listener of undone.length ? undoneListeners : []) {
        try {
          listener(undone);
        } catch {
          // A listener's own error must not hide why this write failed.
        }
      }
    } else {
      writes = []; // the base is out of date, so nothing pending can be replayed
      for (const key of Object.keys(after) as CollectionKey[])
        if (after[key] !== before[key]) rollback(key, before, after);
    }
    throw error;
  } finally {
    if (writes.every((w) => w.ok)) {
      writes = [];
      base = null;
    }
  }
}

let counter = 0;
export const newId = (prefix: string) =>
  stable(
    `id:${prefix}`,
    () =>
      `${prefix}-${Date.now().toString(36).toUpperCase()}${(counter++).toString(36).toUpperCase()}`,
  );
export const nowIso = () => stable("time", () => new Date().toISOString());

/** The kinds of write `resource()` makes, so a rule can tell creating from changing. */
export type WriteKind = "create" | "update" | "remove" | "replaceAll";

/**
 * Who may write a collection, as the server would check it. `what` names the collection in the
 * refusal: "The Helpdesk role cannot change discovery scans."
 */
export interface WriteRule {
  allow: (actor: Actor, kind: WriteKind) => boolean;
  what: string;
  /**
   * Optional check on each row the write adds, changes or removes, given the row before and after
   * (one of them missing for an add or a remove). Refused with `rowRefusal`.
   */
  allowRow?: (
    actor: Actor,
    db: Database,
    before: Row | undefined,
    after: Row | undefined,
  ) => boolean;
  rowRefusal?: string;
}

/**
 * Typed load and write for one collection that needs no extra business rules. With a rule, every write checks it first, inside the write, so a
 * replay after a failed write checks again; a refused write changes nothing and rejects with 403.
 * With a `subject`, every row the write adds, changes or removes is recorded in the audit trail.
 */
export function resource<K extends CollectionKey>(
  key: K,
  rule?: WriteRule,
  subject?: AuditSubject,
) {
  type T = Database[K][number] & Row;
  const rows = (db: Database) => db[key] as unknown as T[];
  const patch = (list: T[]) => ({ [key]: list }) as unknown as Partial<Database>;
  const write = (kind: WriteKind, change: (db: Database) => T[]) =>
    mutate((db) => {
      const next = change(db);
      // Compare rows themselves, not ids, so a row that reuses another's id is still seen.
      const old = rows(db);
      const kept = new Set<T>(next);
      const was = new Set<T>(old);
      const touched: [T | undefined, T | undefined][] = [
        ...next
          .filter((x) => !was.has(x))
          .map((x): [T | undefined, T] => [old.find((o) => o.id === x.id), x]),
        ...old.filter((x) => !kept.has(x)).map((x): [T, T | undefined] => [x, undefined]),
      ];
      if (rule) {
        const actor = actorIn(db);
        if (!rule.allow(actor, kind))
          throw new ApiError(`The ${actor.role.name} role cannot change ${rule.what}.`, 403);
        const { allowRow } = rule;
        if (allowRow) {
          for (const [before, after] of touched)
            if (!allowRow(actor, db, before, after))
              throw new ApiError(
                rule.rowRefusal ?? `The ${actor.role.name} role cannot change that.`,
                403,
              );
        }
      }
      if (!subject) return patch(next);
      const userId = actorIn(db).user.id;
      // A row replaced by a new copy is an update, already paired above, not a delete.
      const ids = new Set(next.map((x) => x.id));
      const changed = touched.filter(([before, after]) => after || !ids.has(before!.id));
      const events: AuditEvent[] = changed.flatMap(([before, after]) =>
        rowEvents(subject, before, after).map((e) => ({
          ...e,
          id: newId("AUD"),
          userId,
          timestamp: nowIso(),
        })),
      );
      return events.length ? { ...patch(next), audit: [...events, ...db.audit] } : patch(next);
    });
  return {
    load: () => loadCollection(key),
    create: (row: T) => write("create", (db) => [row, ...rows(db)]),
    update: (id: string, changes: Partial<T>) =>
      write("update", (db) => rows(db).map((x) => (x.id === id ? { ...x, ...changes } : x))),
    remove: (id: string) => write("remove", (db) => rows(db).filter((x) => x.id !== id)),
    replaceAll: (list: T[]) => write("replaceAll", () => list),
  };
}
