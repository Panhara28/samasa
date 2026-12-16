import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ImportExportView } from "@/components/views/import-export";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.importExport.title };

export default function ImportExportPage() {
  return (
    <PageShell page="importExport">
      <ImportExportView />
    </PageShell>
  );
}
