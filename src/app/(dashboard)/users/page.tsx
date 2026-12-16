import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { UsersView } from "@/components/views/users";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.users.title };

export default function UsersPage() {
  return (
    <PageShell page="users">
      <UsersView />
    </PageShell>
  );
}
