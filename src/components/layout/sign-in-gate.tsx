"use client";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { signedInUser, signInChoices } from "@/lib/sign-in";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";

/**
 * Shows the sign-in screen instead of the app when the session names a user the data no longer has
 * (deleted in another tab, or a reset), rather than letting them in as the first user.
 */
export function SignInGate({ children }: { children: React.ReactNode }) {
  const ready = useSession((s) => s.ready);
  const userId = useSession((s) => s.userId);
  const users = useDb((s) => s.db.users);
  // Before the stored session is read, render as the server did.
  if (!ready || signedInUser(users, userId)) return children;
  return <SignIn />;
}

function SignIn() {
  const t = useT();
  const users = useDb((s) => s.db.users);
  const roles = useDb((s) => s.db.roles);
  const set = useSession((s) => s.set);
  const choices = signInChoices(users);
  return (
    <main className="grid min-h-svh place-items-center p-4">
      <section
        aria-labelledby="sign-in-title"
        className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm"
      >
        <h1 id="sign-in-title" className="flex items-center gap-2 text-lg font-semibold">
          <LogIn className="size-5" />
          {t("Sign in")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("The account you were signed in as no longer exists. Choose who to sign in as.")}
        </p>
        <ul className="mt-4 max-h-[60svh] space-y-1 overflow-y-auto">
          {choices.map((u) => (
            <li key={u.id}>
              <Button
                variant="ghost"
                className="h-auto w-full justify-between py-2"
                // A fresh session: the old tenant choice belonged to someone else.
                onClick={() => set({ userId: u.id, tenantId: "all" })}
              >
                <span className="font-medium">{u.name}</span>
                <span className="text-xs text-muted-foreground">
                  {roles.find((r) => r.id === u.roleId)?.name ?? u.roleId}
                </span>
              </Button>
            </li>
          ))}
        </ul>
        {!choices.length && (
          <div className="mt-4 space-y-3">
            <p className="text-sm">{t("No active users. Reset the demo data to start again.")}</p>
            <Button
              onClick={() => {
                useDb.getState().reset();
                set({ userId: "U-01", tenantId: "all", setup: null });
              }}
            >
              {t("Reset demo data")}
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
