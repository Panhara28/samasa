import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { VulnerabilitiesView } from "@/components/views/vulnerabilities";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.vulnerabilities.title };

export default function VulnerabilitiesPage() {
  return (
    <PageShell page="vulnerabilities">
      <VulnerabilitiesView />
    </PageShell>
  );
}
