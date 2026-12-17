"use client";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";

export function Providers({ children }: { children: React.ReactNode }) {
  const locale = useSession((s) => s.locale);

  useEffect(() => {
    void Promise.all([useSession.persist.rehydrate(), useDb.persist.rehydrate()]).then(() =>
      useSession.setState({ ready: true }),
    );
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster position="bottom-right" closeButton />
    </ThemeProvider>
  );
}
