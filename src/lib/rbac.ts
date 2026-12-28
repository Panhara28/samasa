import type { CI, Capability, CrudAction, Role, User } from "@/types";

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

/** Who may add, change or delete CI types and their attributes. */
export const canManageCiTypes = (actor: Actor) =>
  actor.role.id === "admin" || actor.role.id === "manager";
