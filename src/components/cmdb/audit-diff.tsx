"use client";
import { ArrowRight } from "lucide-react";
import type { AuditEvent } from "@/types";
import { fieldLabel } from "@/lib/domain";
import { useDb } from "@/stores/db";

/** Old value -> new value, marked by strike-through and +/- as well as color. */
export function AuditDiff({ event }: { event: AuditEvent }) {
  const types = useDb((s) => s.db.ciTypes);
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 text-xs">
      {event.field && (
        <span className="text-muted-foreground">{fieldLabel(event.field, types)}</span>
      )}
      {event.oldValue !== null && (
        <del className="max-w-52 truncate rounded bg-crit/10 px-1.5 py-0.5 text-crit">
          {event.oldValue}
        </del>
      )}
      {event.oldValue !== null && event.newValue !== null && (
        <ArrowRight className="size-3 text-muted-foreground" aria-label="changed to" />
      )}
      {event.newValue !== null && (
        <ins className="max-w-52 truncate rounded bg-ok/10 px-1.5 py-0.5 text-ok no-underline">
          {event.newValue}
        </ins>
      )}
    </span>
  );
}
