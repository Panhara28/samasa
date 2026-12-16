import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { BaselinesView } from "@/components/views/baselines";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.baselines.title };

export default function BaselinesPage() {
  return (
    <PageShell page="baselines">
      <BaselinesView />
    </PageShell>
  );
}
