"use client";
import { useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { loadCollection } from "@/lib/api";
import { useDb, useLoadStatus, type LoadStatus } from "@/stores/db";
import { useSession } from "@/stores/session";
import { usePermissions } from "@/hooks/use-permissions";
import { useTenant } from "@/hooks/use-tenant";
import { auditVisible } from "@/lib/audit";
import type { AuditEvent, CollectionKey, Database, User } from "@/types";

/** Keep the rows the user's tenant view shows; rows without a tenantId are shared by everyone. */
function scope<T>(rows: T[], shows: (tenantId: string | undefined) => boolean): T[] {
  return rows.filter((row) => shows((row as { tenantId?: string }).tenantId));
}

export function useResources<K extends CollectionKey>(
  keys: readonly K[],
): { status: LoadStatus; data: Pick<Database, K>; retry: () => void } {
  const ready = useSession((s) => s.ready);
  const { shows, seesUser } = useTenant();
  const { can } = usePermissions();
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
      names.map((k, i) => [
        k,
        k === "users"
          ? (raw[i] as User[]).filter(seesUser)
          : k === "audit"
            ? // Entries about pages the role can't open (admin settings) are not shown either.
              scope(raw[i] as AuditEvent[], shows).filter((e) => auditVisible(e, can))
            : scope(raw[i] as unknown[], shows),
      ]),
    ) as unknown as Pick<Database, K>;
  }, [raw, keyList, shows, seesUser, can]);

  const status: LoadStatus = statuses.includes("error")
    ? "error"
    : ready && statuses.every((s) => s === "success")
      ? "success"
      : "loading";
  const retry = () => keys.forEach((k, i) => statuses[i] !== "success" && void loadCollection(k));
  return { status, data, retry };
}
