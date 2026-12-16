import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LabelsView } from "@/components/views/labels";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.labels.title };

export default function LabelsPage() {
  return (
    <PageShell page="labels">
      <LabelsView />
    </PageShell>
  );
}
