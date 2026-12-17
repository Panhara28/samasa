import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createEmpty } from "@/lib/mock/empty";
import { createSeed } from "@/lib/mock/seed";
import type { CollectionKey, Database } from "@/types";

export type LoadStatus = "loading" | "success" | "error";

interface DbState {
  db: Database;
  reset: () => void;
  /** Replace everything with a first-day system for the setup journey. */
  startEmpty: () => void;
}

/**
 * In-memory mock database, persisted to localStorage.
 * Components never import this directly: they read through `useResources`
 * and write through the functions in `lib/api`.
 */
export const useDb = create<DbState>()(
  persist(
    (set) => ({
      db: createSeed(),
      reset: () => set({ db: createSeed() }),
      startEmpty: () => set({ db: createEmpty() }),
    }),
    {
      name: "cmdb-demo-db",
      version: 4,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ db: s.db }),
      migrate: () => ({ db: createSeed() }),
    },
  ),
);

/** Load status per collection (the mock equivalent of a query cache). */
export const useLoadStatus = create<{ status: Partial<Record<CollectionKey, LoadStatus>> }>()(
  () => ({ status: {} }),
);
