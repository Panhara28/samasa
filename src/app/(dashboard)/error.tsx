"use client";
import { EmptyState } from "@/components/cmdb/states";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      title="This page hit a problem"
      text="Try again. If it keeps happening, reset the demo data in Settings."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
