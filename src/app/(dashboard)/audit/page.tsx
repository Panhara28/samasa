import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { AuditTrailView } from "@/components/views/audit-trail";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.audit.title };

export default function AuditTrailPage() {
  return (
    <PageShell page="audit">
      <AuditTrailView />
    </PageShell>
  );
}
