import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Locale = "en" | "km";

/** Progress through the first-setup journey. Tasks with a live check are not stored here. */
export interface SetupState {
  startedAt: string;
  current: string;
  done: string[];
  skipped: string[];
  open: boolean;
}

interface SessionState {
  /** False until localStorage has been read, which keeps server and client markup identical. */
  ready: boolean;
  userId: string;
  tenantId: string; // "all" or a tenant id
  locale: Locale;
  latency: boolean;
  simulateErrors: boolean;
  compact: boolean;
  /** Guide keys whose tour has been finished in this browser. */
  toursDone: string[];
  /** Null while the sample data is in use. */
  setup: SetupState | null;
  set: (patch: Partial<Omit<SessionState, "set">>) => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      ready: false,
      userId: "U-01",
      tenantId: "all",
      locale: "en",
      latency: true,
      simulateErrors: false,
      compact: false,
      toursDone: [],
      setup: null,
      set: (patch) => set(patch),
    }),
    {
      name: "cmdb-demo-session",
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({
        userId,
        tenantId,
        locale,
        latency,
        simulateErrors,
        compact,
        toursDone,
        setup,
      }) => ({ userId, tenantId, locale, latency, simulateErrors, compact, toursDone, setup }),
    },
  ),
);
