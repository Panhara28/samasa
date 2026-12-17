"use client";
import { useMemo } from "react";
import type { CI, Database } from "@/types";
import { usePermissions } from "./use-permissions";
import { useUrlState } from "./use-url-state";

export const CI_FACETS = [
  "type",
  "status",
  "env",
  "owner",
  "location",
  "tenant",
  "source",
] as const;
export type CiFacet = (typeof CI_FACETS)[number];
export const facetValue = (c: CI, f: CiFacet): string =>
  ({
    type: c.typeId,
    status: c.status,
    env: c.environment,
    owner: c.ownerId ?? "none",
    location: c.location || "none",
    tenant: c.tenantId,
    source: c.source,
  })[f];

/** Filters CIs from the URL query, shared by the explorer and the exporter. */
export function useCiFilter(data: Pick<Database, "cis" | "users">) {
  const url = useUrlState();
  const { canType } = usePermissions();
  const { query } = url;
  const visible = useMemo(
    () => data.cis.filter((c) => canType("view", c.typeId)),
    [data.cis, canType],
  );
  const rows = useMemo(() => {
    const params = new URLSearchParams(query);
    const q = (params.get("q") ?? "").trim().toLowerCase();
    const active = CI_FACETS.map(
      (f) => [f, (params.get(f) ?? "").split(",").filter(Boolean)] as const,
    ).filter(([, v]) => v.length);
    const names = new Map(data.users.map((u) => [u.id, u.name]));
    return visible.filter(
      (c) =>
        active.every(([f, v]) => v.includes(facetValue(c, f))) &&
        (!q ||
          `${c.id} ${c.name} ${c.ipAddress} ${c.location} ${names.get(c.ownerId ?? "") ?? ""} ${c.tags.join(" ")} ${Object.values(c.attributes).join(" ")}`
            .toLowerCase()
            .includes(q)),
    );
  }, [visible, data.users, query]);
  const hasFilters = CI_FACETS.some((f) => url.get(f)) || Boolean(url.get("q"));
  return { url, visible, rows, hasFilters };
}
