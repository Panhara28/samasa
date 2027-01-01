import { differenceInDays, format, formatDistanceToNow } from "date-fns";

export const fmtDate = (iso: string | null) =>
  iso ? format(new Date(iso), "d MMM yyyy") : "Not set";
export const fmtDateTime = (iso: string) => format(new Date(iso), "d MMM yyyy, HH:mm");
export const fmtAgo = (iso: string | null) =>
  iso ? formatDistanceToNow(new Date(iso), { addSuffix: true }) : "Never";
export const daysUntil = (iso: string) => differenceInDays(new Date(iso), new Date());
export const fmtNumber = (n: number) => new Intl.NumberFormat("en-US").format(n);
export const fmtUsd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
const ACRONYMS = /\b(ip|cpu|vcpu|ram|os|gb|tb|id|url|sla)\b/gi;
export const humanize = (key: string) => {
  const s = key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(ACRONYMS, (a) =>
    a.toLowerCase() === "vcpu" ? "vCPU" : a.toUpperCase(),
  );
};

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/** A recorded value as people read it: timestamps as dates, anything else as it is. */
export const fmtValue = (value: string) => (ISO_TIME.test(value) ? fmtDate(value) : value);
