"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { GUIDE_MAP, type GuideKey } from "@/lib/guide";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

/** Opens the module a tutorial is about and starts its on-screen tour. */
export function useStartTour() {
  const router = useRouter();
  return useCallback(
    (key: GuideKey) => {
      let href = GUIDE_MAP[key].href;
      if (key === "ciDetail" && !/^\/cis\/./.test(window.location.pathname)) {
        const { tenantId } = useSession.getState();
        const ci = useDb
          .getState()
          .db.cis.find(
            (c) => (tenantId === "all" || c.tenantId === tenantId) && c.typeId === "server",
          );
        href = ci ? `/cis/${ci.id}` : "/cis";
      } else if (key === "ciDetail") href = window.location.pathname;
      useUi.getState().set({ tour: { key, step: 0 } });
      if (window.location.pathname !== href) router.push(href);
    },
    [router],
  );
}
