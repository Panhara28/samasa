import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { IntegrationsView } from "@/components/views/integrations";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.integrations.title };

export default function IntegrationsPage() {
  return (
    <PageShell page="integrations">
      <IntegrationsView />
    </PageShell>
  );
}
