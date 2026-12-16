import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { IncidentsView } from "@/components/views/incidents";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.incidents.title };

export default function IncidentsPage() {
  return (
    <PageShell page="incidents">
      <IncidentsView />
    </PageShell>
  );
}
