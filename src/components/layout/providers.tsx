"use client";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { toast } from "sonner";
import { SignInGate } from "@/components/layout/sign-in-gate";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { onWritesUndone } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";

export function Providers({ children }: { children: React.ReactNode }) {
  const locale = useSession((s) => s.locale);
  const t = useT();

  useEffect(() => {
    void Promise.all([useSession.persist.rehydrate(), useDb.persist.rehydrate()]).then(() =>
      useSession.setState({ ready: true }),
    );
  }, []);
  // The stored copy was broken and replaced: say so once (the id keeps a second load quiet), and
  // clear the flag, which also saves the demo data over the broken copy.
  const recovered = useDb((s) => s.recovered);
  useEffect(() => {
    if (!recovered) return;
    toast.warning(t("Your saved demo data couldn't be read, so the demo data was reset."), {
      id: "demo-data-recovered",
    });
    useDb.setState({ recovered: false });
  }, [recovered, t]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  // A change that already showed success can be undone later, when one it relied on fails.
  useEffect(
    () =>
      onWritesUndone((reasons) =>
        toast.error(
          reasons.length === 1
            ? t("A change was undone")
            : `${reasons.length} ${t("changes were undone")}`,
          {
            description: `${t("A change it relied on failed, so it is no longer allowed.")} ${[...new Set(reasons.map((r) => r.message))].join(" ")}`,
            duration: 10_000,
          },
        ),
      ),
    [t],
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <SignInGate>{children}</SignInGate>
      </TooltipProvider>
      <Toaster position="bottom-right" closeButton />
    </ThemeProvider>
  );
}
