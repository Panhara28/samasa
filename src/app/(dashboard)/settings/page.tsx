import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SettingsView } from "@/components/views/settings";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.settings.title };

export default function SettingsPage() {
  return (
    <PageShell page="settings">
      <SettingsView />
    </PageShell>
  );
}
