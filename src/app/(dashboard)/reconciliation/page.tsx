import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ReconciliationView } from "@/components/views/reconciliation";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.reconciliation.title };

export default function ReconciliationPage() {
  return (
    <PageShell page="reconciliation">
      <ReconciliationView />
    </PageShell>
  );
}
