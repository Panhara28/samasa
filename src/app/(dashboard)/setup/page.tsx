import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SetupView } from "@/components/views/setup";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.setup.title };

export default function SetupPage() {
  return (
    <PageShell page="setup">
      <SetupView />
    </PageShell>
  );
}
