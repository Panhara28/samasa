"use client";
import { useCallback, useMemo } from "react";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import {
  defaultTenant,
  effectiveTenant,
  inScope,
  sharesTenant,
  visibleTenants,
} from "@/lib/tenancy";
import type { User } from "@/types";

/**
 * The signed-in user's tenant view: the tenant picked in the header as it applies to them, the
 * tenants they may pick, whether a row is shown, and the tenant a new row goes to.
 */
export function useTenant() {
  const userId = useSession((s) => s.userId);
  const selected = useSession((s) => s.tenantId);
  const users = useDb((s) => s.db.users);
  const tenants = useDb((s) => s.db.tenants);
  const user = useMemo(() => users.find((u) => u.id === userId) ?? users[0], [users, userId]);
  const shows = useCallback(
    (rowTenant: string | undefined) => (user ? inScope(user, selected, rowTenant) : true),
    [user, selected],
  );
  const seesUser = useCallback(
    (other: Pick<User, "tenantIds">) => (user ? sharesTenant(user, other) : true),
    [user],
  );
  return useMemo(
    () => ({
      /** May the signed-in user see this person? Only people who share a tenant with them. */
      seesUser,
      /** The header's choice for this user: a tenant id, or "all" (all of theirs). */
      active: user ? effectiveTenant(user, selected) : selected,
      /** Active tenants this user may pick. */
      options: user ? visibleTenants(user, tenants) : tenants.filter((t) => t.active),
      /** Is a row of this tenant shown now? Rows without a tenant always are. */
      shows,
      /** The tenant a new row goes to. */
      forNew: user ? defaultTenant(user, selected, tenants) : (tenants[0]?.id ?? ""),
    }),
    [user, selected, tenants, shows, seesUser],
  );
}

/** Outside React: is a row of this tenant shown for the signed-in user right now? */
export function tenantShows(rowTenant: string | undefined): boolean {
  const { userId, tenantId } = useSession.getState();
  const users = useDb.getState().db.users;
  const user = users.find((u) => u.id === userId) ?? users[0];
  return user ? inScope(user, tenantId, rowTenant) : true;
}
