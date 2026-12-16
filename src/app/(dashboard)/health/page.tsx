import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { HealthView } from "@/components/views/platform";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.health.title };

export default function HealthPage() {
  return (
    <PageShell page="health">
      <HealthView />
    </PageShell>
  );
}
