import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createEmpty } from "@/lib/mock/empty";
import { createSeed } from "@/lib/mock/seed";
import { usableStored } from "@/lib/stored-db";
import type { CollectionKey, Database } from "@/types";

export type LoadStatus = "loading" | "success" | "error";

interface DbState {
  db: Database;
  /** The stored copy couldn't be used, so this load started from the demo data. Not stored. */
  recovered: boolean;
  reset: () => void;
  /** Replace everything with a first-day system for the setup journey. */
  startEmpty: () => void;
}

/** The stored copy's shape version: a copy saved by another version starts again from the demo data. */
export const DB_VERSION = 9;

/**
 * In-memory mock database, persisted to localStorage.
 * Components never import this directly: they read through `useResources`
 * and write through the functions in `lib/api`.
 */
export const useDb = create<DbState>()(
  persist(
    (set) => ({
      db: createSeed(),
      recovered: false,
      reset: () => set({ db: createSeed() }),
      startEmpty: () => set({ db: createEmpty() }),
    }),
    {
      name: "cmdb-demo-db",
      version: DB_VERSION,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ db: s.db }),
      migrate: () => ({ db: createSeed() }),
      // A stored copy that isn't a usable database would crash every page: start from the demo data.
      merge: (persisted, current) =>
        persisted === undefined || persisted === null
          ? current
          : usableStored(persisted)
            ? { ...current, db: persisted.db }
            : { ...current, recovered: true },
    },
  ),
);

/** Load status per collection (the mock equivalent of a query cache). */
export const useLoadStatus = create<{ status: Partial<Record<CollectionKey, LoadStatus>> }>()(
  () => ({ status: {} }),
);
