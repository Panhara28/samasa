"use client";
import { useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { loadCollection } from "@/lib/api";
import { useDb, useLoadStatus, type LoadStatus } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CollectionKey, Database } from "@/types";

/** Keep rows of the active tenant; rows without a tenantId are shared by everyone. */
function scope<T>(rows: T[], tenantId: string): T[] {
  if (tenantId === "all") return rows;
  return rows.filter((row) => {
    const owner = (row as { tenantId?: string }).tenantId;
    return owner === undefined || owner === tenantId;
  });
}

export function useResources<K extends CollectionKey>(
  keys: readonly K[],
): { status: LoadStatus; data: Pick<Database, K>; retry: () => void } {
  const ready = useSession((s) => s.ready);
  const tenantId = useSession((s) => s.tenantId);
  const raw = useDb(useShallow((s) => keys.map((k) => s.db[k]) as unknown[]));
  const statuses = useLoadStatus(useShallow((s) => keys.map((k) => s.status[k])));
  const missing = keys.filter((_, i) => statuses[i] === undefined).join(",");

  useEffect(() => {
    if (ready && missing) for (const key of missing.split(",") as K[]) void loadCollection(key);
  }, [ready, missing]);

  const keyList = keys.join(",");
  const data = useMemo(() => {
    const names = keyList.split(",");
    return Object.fromEntries(
      names.map((k, i) => [k, scope(raw[i] as unknown[], tenantId)]),
    ) as unknown as Pick<Database, K>;
  }, [raw, keyList, tenantId]);

  const status: LoadStatus = statuses.includes("error")
    ? "error"
    : ready && statuses.every((s) => s === "success")
      ? "success"
      : "loading";
  const retry = () => keys.forEach((k, i) => statuses[i] !== "success" && void loadCollection(k));
  return { status, data, retry };
}
