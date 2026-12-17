import { create } from "zustand";
import type { GuideKey } from "@/lib/guide";

/** Global UI state: which app-wide overlay is open. `ciForm` is "new" or the id of the CI being edited. */
interface UiState {
  paletteOpen: boolean;
  ciForm: string | null;
  tour: { key: GuideKey; step: number } | null;
  set: (patch: Partial<Omit<UiState, "set">>) => void;
}
export const useUi = create<UiState>()((set) => ({
  paletteOpen: false,
  ciForm: null,
  tour: null,
  set: (patch) => set(patch),
}));
