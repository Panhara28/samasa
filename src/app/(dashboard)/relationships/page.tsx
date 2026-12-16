import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RelationshipMapView } from "@/components/views/relationship-map";
import { PAGES } from "@/lib/nav";

export const metadata: Metadata = { title: PAGES.relationships.title };

export default function RelationshipMapPage() {
  return (
    <PageShell page="relationships">
      <RelationshipMapView />
    </PageShell>
  );
}
