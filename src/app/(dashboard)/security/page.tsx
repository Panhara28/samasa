import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SecurityView } from "@/components/views/platform";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.security.title };

export default function SecurityPage() {
  return (
    <PageShell page="security">
      <SecurityView />
    </PageShell>
  );
}
