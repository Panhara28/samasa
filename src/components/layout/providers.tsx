"use client";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { toast } from "sonner";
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
    void Promise.all([useSession.persist.rehydrate(), useDb.persist.rehydrate()]).then(() => {
      useSession.setState({ ready: true });
      if (useDb.getState().recovered)
        toast.warning("Your saved demo data couldn't be read, so the demo data was reset.");
    });
  }, []);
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
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster position="bottom-right" closeButton />
    </ThemeProvider>
  );
}
