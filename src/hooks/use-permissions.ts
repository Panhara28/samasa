"use client";
import { useMemo } from "react";
import { canOnCi, hasCapability } from "@/lib/rbac";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import type { CI, Capability, CrudAction } from "@/types";

export function usePermissions() {
  const userId = useSession((s) => s.userId);
  const users = useDb((s) => s.db.users);
  const roles = useDb((s) => s.db.roles);
  return useMemo(() => {
    const user = users.find((u) => u.id === userId) ?? users[0];
    const role = roles.find((r) => r.id === user.roleId) ?? roles[0];
    const actor = { user, role };
    return {
      ...actor,
      can: (cap: Capability) => hasCapability(actor, cap),
      canCi: (action: CrudAction, ci: Pick<CI, "typeId" | "ownerId">) =>
        canOnCi(actor, action, ci.typeId, ci),
      canType: (action: CrudAction, typeId: string) => canOnCi(actor, action, typeId),
      canAny: (action: CrudAction) => Object.values(role.permissions).some((p) => p[action]),
    };
  }, [userId, users, roles]);
}
