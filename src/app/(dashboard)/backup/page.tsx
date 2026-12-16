import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { BackupView } from "@/components/views/platform";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.backup.title };

export default function BackupPage() {
  return (
    <PageShell page="backup">
      <BackupView />
    </PageShell>
  );
}
