import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { WorkflowsView } from "@/components/views/workflows";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.workflows.title };

export default function WorkflowsPage() {
  return (
    <PageShell page="workflows">
      <WorkflowsView />
    </PageShell>
  );
}
