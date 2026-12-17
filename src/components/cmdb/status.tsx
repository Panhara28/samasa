import {
  Ban,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  OctagonAlert,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

type Tone = "ok" | "warn" | "crit" | "idle" | "info";
const TONES: Record<Tone, string> = {
  ok: "text-ok border-ok/30 bg-ok/10",
  warn: "text-warn border-warn/30 bg-warn/10",
  crit: "text-crit border-crit/30 bg-crit/10",
  idle: "text-idle border-idle/30 bg-idle/10",
  info: "text-info border-info/30 bg-info/10",
};
/** One place decides what every status word looks like: tone + icon, never color alone. */
const STATUS: Record<string, [Tone, LucideIcon]> = {
  Active: ["ok", CircleCheck],
  "In Maintenance": ["warn", Wrench],
  Retired: ["idle", Ban],
  Planned: ["info", CalendarClock],
  Critical: ["crit", OctagonAlert],
  High: ["crit", CircleAlert],
  Medium: ["warn", TriangleAlert],
  Low: ["idle", CircleDashed],
  New: ["info", CircleDashed],
  "In Progress": ["warn", CalendarClock],
  "On Hold": ["idle", CirclePause],
  Resolved: ["ok", CircleCheck],
  Closed: ["idle", CircleCheck],
  Pending: ["warn", CalendarClock],
  Approved: ["ok", CircleCheck],
  Rejected: ["crit", Ban],
  Implemented: ["info", CircleCheck],
  Open: ["crit", CircleAlert],
  Investigating: ["warn", CalendarClock],
  "Known Error": ["info", TriangleAlert],
  Merged: ["ok", CircleCheck],
  Ignored: ["idle", Ban],
  Accepted: ["info", CircleCheck],
  Reverted: ["ok", CircleCheck],
  Mitigating: ["warn", Wrench],
  Patched: ["ok", CircleCheck],
  "Risk Accepted": ["idle", CirclePause],
  Completed: ["ok", CircleCheck],
  Failed: ["crit", OctagonAlert],
  Success: ["ok", CircleCheck],
  Passed: ["ok", CircleCheck],
  "Not tested": ["idle", CircleDashed],
  Healthy: ["ok", CircleCheck],
  Degraded: ["warn", TriangleAlert],
  Offline: ["crit", OctagonAlert],
  Connected: ["ok", CircleCheck],
  Disconnected: ["idle", Ban],
  Expired: ["crit", OctagonAlert],
  ok: ["ok", CircleCheck],
  warning: ["warn", TriangleAlert],
  critical: ["crit", OctagonAlert],
  unknown: ["idle", CircleDashed],
  create: ["ok", CircleCheck],
  update: ["info", CircleDashed],
  delete: ["crit", Ban],
  relate: ["idle", CircleDashed],
  new: ["ok", CircleCheck],
  updated: ["info", CircleDashed],
  unchanged: ["idle", CircleDashed],
};
const LABELS: Record<string, string> = {
  ok: "Healthy",
  warning: "Warning",
  critical: "Critical",
  unknown: "Not monitored",
  create: "Created",
  update: "Updated",
  delete: "Deleted",
  relate: "Relationship",
  new: "New",
  updated: "Updated",
  unchanged: "Unchanged",
};

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  const t = useT();
  const [tone, Ico] = STATUS[value] ?? ["idle", CircleDashed];
  return (
    <span
      className={cn(
        "inline-flex h-5.5 w-fit shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      <Ico className="size-3" aria-hidden />
      {t(LABELS[value] ?? value)}
    </span>
  );
}

export const STATUS_COLOR: Record<string, string> = {
  Active: "var(--ok)",
  "In Maintenance": "var(--warn)",
  Retired: "var(--idle)",
  Planned: "var(--info)",
  ok: "var(--ok)",
  warning: "var(--warn)",
  critical: "var(--crit)",
  unknown: "var(--idle)",
};
