import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { DiscoveryView } from "@/components/views/discovery";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.discovery.title };

export default function DiscoveryPage() {
  return (
    <PageShell page="discovery">
      <DiscoveryView />
    </PageShell>
  );
}
