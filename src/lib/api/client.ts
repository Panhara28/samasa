import { useDb, useLoadStatus } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CollectionKey, Database } from "@/types";
import type { Actor } from "@/lib/rbac";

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

export function getActor(): Actor {
  const db = getDb();
  const user = db.users.find((u) => u.id === useSession.getState().userId) ?? db.users[0];
  const role = db.roles.find((r) => r.id === user.roleId) ?? db.roles[0];
  return { user, role };
}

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

/** Put back only the rows this mutation touched, so concurrent edits survive a rollback. */
function rollback<K extends CollectionKey>(key: K, before: Database, after: Database) {
  const old = new Map((before[key] as Row[]).map((x) => [x.id, x]));
  const next = new Map((after[key] as Row[]).map((x) => [x.id, x]));
  const current = getDb()[key] as Row[];
  const kept = current
    .filter((x) => old.has(x.id) || !next.has(x.id))
    .map((x) => (old.get(x.id) !== next.get(x.id) ? (old.get(x.id) ?? x) : x));
  const present = new Set(kept.map((x) => x.id));
  const removed = (before[key] as Row[]).filter((x) => !next.has(x.id) && !present.has(x.id));
  useDb.setState((s) => ({ db: { ...s.db, [key]: [...removed, ...kept] } }));
}

/** Optimistic write: applied at once, confirmed after the simulated round trip, rolled back on failure. */
export async function mutate(apply: (db: Database) => Partial<Database>): Promise<void> {
  const before = getDb();
  const patch = apply(before);
  const after: Database = { ...before, ...patch };
  useDb.setState({ db: after });
  try {
    await network();
  } catch (error) {
    for (const key of Object.keys(patch) as CollectionKey[]) rollback(key, before, after);
    throw error;
  }
}

let counter = 0;
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}${(counter++).toString(36).toUpperCase()}`;
export const nowIso = () => new Date().toISOString();

/** Typed CRUD for any collection that needs no extra business rules. */
export function resource<K extends CollectionKey>(key: K) {
  type T = Database[K][number] & Row;
  const rows = (db: Database) => db[key] as unknown as T[];
  const patch = (list: T[]) => ({ [key]: list }) as unknown as Partial<Database>;
  return {
    load: () => loadCollection(key),
    create: (row: T) => mutate((db) => patch([row, ...rows(db)])),
    update: (id: string, changes: Partial<T>) =>
      mutate((db) => patch(rows(db).map((x) => (x.id === id ? { ...x, ...changes } : x)))),
    remove: (id: string) => mutate((db) => patch(rows(db).filter((x) => x.id !== id))),
    replaceAll: (list: T[]) => mutate(() => patch(list)),
  };
}
