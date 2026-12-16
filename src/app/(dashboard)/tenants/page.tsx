import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { TenantsView } from "@/components/views/platform";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.tenants.title };

export default function TenantsPage() {
  return (
    <PageShell page="tenants">
      <TenantsView />
    </PageShell>
  );
}
