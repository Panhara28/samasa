import type { User } from "@/types";

/** The signed-in user, or null when the session names someone the data no longer has. */
export function signedInUser(users: User[], userId: string): User | null {
  return users.find((u) => u.id === userId) ?? null;
}

/** Who the sign-in screen offers: active users, by name. */
export function signInChoices(users: User[]): User[] {
  return users.filter((u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
}
