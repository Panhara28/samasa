import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { CiExplorerView } from "@/components/views/ci-explorer";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.cis.title };

export default function CiExplorerPage() {
  return (
    <PageShell page="cis">
      <CiExplorerView />
    </PageShell>
  );
}
