import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LifecycleView } from "@/components/views/lifecycle";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.lifecycle.title };

export default function LifecyclePage() {
  return (
    <PageShell page="lifecycle">
      <LifecycleView />
    </PageShell>
  );
}
