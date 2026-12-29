import type { CI, Capability, CrudAction, License, Role, User } from "@/types";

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
