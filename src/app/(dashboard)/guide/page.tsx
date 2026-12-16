import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { GuideView } from "@/components/views/guide";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.guide.title };

export default function GuidePage() {
  return (
    <PageShell page="guide">
      <GuideView />
    </PageShell>
  );
}
