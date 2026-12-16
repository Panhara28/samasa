import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ServicesView } from "@/components/views/services";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.services.title };

export default function ServicesPage() {
  return (
    <PageShell page="services">
      <ServicesView />
    </PageShell>
  );
}
