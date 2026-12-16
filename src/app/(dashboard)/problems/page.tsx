import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ProblemsView } from "@/components/views/problems";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.problems.title };

export default function ProblemsPage() {
  return (
    <PageShell page="problems">
      <ProblemsView />
    </PageShell>
  );
}
