import type { CI, Capability, CrudAction, License, Role, SavedView, User } from "@/types";

export interface Actor {
  user: User;
  role: Role;
}

export function canOnCi(
  actor: Actor,
  action: CrudAction,
  typeId: string,
  ci?: Pick<CI, "ownerId">,
): boolean {
  if (!actor.role.permissions[typeId]?.[action]) return false;
  if (action === "view" || !actor.role.ownOnly || !ci) return true;
  return ci.ownerId === actor.user.id;
}
export const hasCapability = (actor: Actor, cap: Capability) => actor.role.capabilities[cap];

/**
 * May the actor do this to a license? It needs the permission on licenses (the "license-ci" type).
 * Licenses have no owner of their own, so a role limited to its own CIs may only touch a license
 * that covers at least one CI and only CIs it owns.
 */
export function canOnLicense(
  actor: Actor,
  action: CrudAction,
  license: Pick<License, "ciIds">,
  cis: Pick<CI, "id" | "ownerId">[],
): boolean {
  if (!canOnCi(actor, action, "license-ci")) return false;
  if (action === "view" || !actor.role.ownOnly) return true;
  return (
    license.ciIds.length > 0 &&
    license.ciIds.every((id) => cis.find((c) => c.id === id)?.ownerId === actor.user.id)
  );
}

/** Who may add, change or delete CI types and their attributes. */
export const canManageCiTypes = (actor: Actor) =>
  actor.role.id === "admin" || actor.role.id === "manager";

type View = Pick<SavedView, "ownerId" | "tenantId">;

/**
 * May the actor make this change to a saved view (`before` absent: create; `after` absent: remove)?
 * A new view is the actor's own; only its owner or an admin changes or removes it, and the owner stays.
 * A view without a tenant shows in every tenant, so only users of every tenant may touch one. Which
 * tenants the actor may use is checked separately for every write.
 */
export function canChangeSavedView(actor: Actor, before?: View, after?: View): boolean {
  const rows = [before, after].filter((r): r is View => r !== undefined);
  // An empty tenant is no tenant anyone could see the view in.
  if (rows.some((r) => r.tenantId === "")) return false;
  if (rows.some((r) => r.tenantId === undefined) && !actor.user.allTenants) return false;
  if (!before) return after?.ownerId === actor.user.id;
  const mayTouch = before.ownerId === actor.user.id || hasCapability(actor, "admin");
  return mayTouch && (!after || after.ownerId === before.ownerId);
}
