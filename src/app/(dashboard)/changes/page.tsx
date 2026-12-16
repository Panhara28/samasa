import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ChangesView } from "@/components/views/changes";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.changes.title };

export default function ChangesPage() {
  return (
    <PageShell page="changes">
      <ChangesView />
    </PageShell>
  );
}
