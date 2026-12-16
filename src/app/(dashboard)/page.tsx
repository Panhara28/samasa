import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { DashboardView } from "@/components/views/dashboard";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.dashboard.title };

export default function DashboardPage() {
  return (
    <PageShell page="dashboard">
      <DashboardView />
    </PageShell>
  );
}
