import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { DataQualityView } from "@/components/views/data-quality";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.dataQuality.title };

export default function DataQualityPage() {
  return (
    <PageShell page="dataQuality">
      <DataQualityView />
    </PageShell>
  );
}
