"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Filters, tabs and open records live in the URL so any view can be shared. */
export function useUrlState() {
  const params = useSearchParams();
  const pathname = usePathname();
  const set = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      // A save can finish after the person has moved on. Do not pull the address back to the old page.
      if (window.location.pathname !== pathname) return;
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch))
        if (v) next.set(k, v);
        else next.delete(k);
      const qs = next.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );
  const get = useCallback((key: string, fallback = "") => params.get(key) ?? fallback, [params]);
  const list = useCallback(
    (key: string) => (params.get(key) ?? "").split(",").filter(Boolean),
    [params],
  );
  return { get, list, set, query: params.toString() };
}
