import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ReportsView } from "@/components/views/reports";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.reports.title };

export default function ReportsPage() {
  return (
    <PageShell page="reports">
      <ReportsView />
    </PageShell>
  );
}
