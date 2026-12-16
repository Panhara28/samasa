import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ServiceMapView } from "@/components/views/services";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.serviceMap.title };

export default function ServiceMapPage() {
  return (
    <PageShell page="serviceMap">
      <ServiceMapView />
    </PageShell>
  );
}
