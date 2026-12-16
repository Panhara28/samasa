import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { CiTypesView } from "@/components/views/ci-types";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.ciTypes.title };

export default function CiTypesPage() {
  return (
    <PageShell page="ciTypes">
      <CiTypesView />
    </PageShell>
  );
}
