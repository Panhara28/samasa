import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { GovernanceView } from "@/components/views/governance";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.governance.title };

export default function GovernancePage() {
  return (
    <PageShell page="governance">
      <GovernanceView />
    </PageShell>
  );
}
