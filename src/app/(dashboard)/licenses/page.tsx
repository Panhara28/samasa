import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LicensesView } from "@/components/views/licenses";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.licenses.title };

export default function LicensesPage() {
  return (
    <PageShell page="licenses">
      <LicensesView />
    </PageShell>
  );
}
