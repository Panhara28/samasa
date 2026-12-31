import { afterEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/lib/mock/seed";
import { usableStored } from "@/lib/stored-db";
import { DB_VERSION, useDb } from "./db";

// The store reads the browser's storage when it is created, so set up an in-memory one first.
const memory = vi.hoisted(() => {
  const m = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  } as Storage;
  return m;
});

const store = (state: unknown, version = DB_VERSION) =>
  memory.set("cmdb-demo-db", JSON.stringify({ state, version }));

afterEach(() => {
  memory.clear();
  useDb.setState({ db: createSeed(), recovered: false });
});

describe("useDb loading what the browser stored", () => {
  it("keeps a usable stored copy", async () => {
    const db = createSeed();
    db.cis = db.cis.slice(0, 3);
    store({ db });
    await useDb.persist.rehydrate();
    expect(useDb.getState().db.cis).toHaveLength(3);
    expect(useDb.getState().recovered).toBe(false);
  });

  it("starts from the demo data, and says so, when the stored copy is broken", async () => {
    store({ db: { ...createSeed(), users: "broken" } });
    await useDb.persist.rehydrate();
    expect(useDb.getState().db.users.map((u) => u.id)).toEqual(createSeed().users.map((u) => u.id));
    expect(useDb.getState().db.cis).toHaveLength(createSeed().cis.length);
    expect(useDb.getState().recovered).toBe(true);
    // Clearing the flag (the app does it after the notice) saves the demo data over the broken copy.
    useDb.setState({ recovered: false });
    const saved = JSON.parse(memory.get("cmdb-demo-db")!).state;
    expect(usableStored(saved)).toBe(true);
    expect(saved.recovered).toBeUndefined();
  });

  it("starts from the demo data, quietly, when nothing is stored", async () => {
    await useDb.persist.rehydrate();
    expect(useDb.getState().db.cis).toHaveLength(createSeed().cis.length);
    expect(useDb.getState().recovered).toBe(false);
  });
});
