import type { Capability, Requirement } from "@/types";

export interface PageMeta {
  href: string;
  title: string;
  description: string;
  icon: string;
  reqs: Requirement[];
  cap?: Capability;
}
const p = (
  href: string,
  title: string,
  icon: string,
  description: string,
  reqs: string,
  cap?: Capability,
): PageMeta => ({
  href,
  title,
  icon,
  description,
  cap,
  reqs: reqs
    .split(" ")
    .filter(Boolean)
    .map((x) => {
      const [id, priority] = x.split(":");
      return { id, priority: priority as Requirement["priority"] };
    }),
});

export const PAGES = {
  dashboard: p(
    "/",
    "Dashboard",
    "layout-dashboard",
    "Estate health, tickets and recent activity at a glance",
    "F1:M",
  ),
  setup: p(
    "/setup",
    "First setup",
    "list-checks",
    "What to fill in first, what comes next, and why",
    "",
  ),
  guide: p("/guide", "Guide", "book-open", "Step-by-step tutorials for every module", ""),
  cis: p(
    "/cis",
    "CI Explorer",
    "boxes",
    "Search, filter and manage every configuration item",
    "A1:M A6:M",
  ),
  relationships: p(
    "/relationships",
    "Relationship Map",
    "waypoints",
    "Explore how configuration items depend on each other",
    "A3:M A4:S",
  ),
  ciTypes: p(
    "/ci-types",
    "CI Types & Attributes",
    "shapes",
    "Define CI types and their fields without code",
    "A2:M",
  ),
  audit: p("/audit", "Audit Trail", "history", "Who changed what, and when", "A5:M"),
  importExport: p(
    "/import-export",
    "Import / Export",
    "arrow-left-right",
    "Load CIs from CSV or Excel, and export your inventory",
    "B1:M",
  ),
  discovery: p(
    "/discovery",
    "Discovery Scans",
    "radar",
    "Find devices on the network automatically",
    "B2:S B4:S",
    "discovery",
  ),
  reconciliation: p(
    "/reconciliation",
    "Reconciliation",
    "git-merge",
    "Resolve duplicate records from different sources",
    "B3:S",
    "discovery",
  ),
  labels: p(
    "/labels",
    "Asset Labels (QR)",
    "qr-code",
    "Print QR labels and look up a CI by scanning",
    "B5:O",
  ),
  incidents: p(
    "/incidents",
    "Incidents",
    "siren",
    "Track service interruptions and the CIs involved",
    "C1:M",
  ),
  changes: p(
    "/changes",
    "Changes",
    "git-pull-request",
    "Plan changes, assess impact and approve",
    "C2:M",
  ),
  problems: p(
    "/problems",
    "Problems",
    "bug",
    "Find the root cause behind recurring incidents",
    "C3:S",
  ),
  services: p(
    "/services",
    "Service Catalog",
    "briefcase",
    "Business services and the CIs that support them",
    "C4:S",
  ),
  serviceMap: p(
    "/service-map",
    "Service Map",
    "workflow",
    "Layered view from service to network",
    "C5:O",
  ),
  lifecycle: p(
    "/lifecycle",
    "Lifecycle",
    "refresh-cw",
    "Move assets from order to disposal",
    "F2:S",
  ),
  licenses: p(
    "/licenses",
    "Licenses & Contracts",
    "key-round",
    "Seat usage, renewals and cost",
    "F3:S",
  ),
  dataQuality: p(
    "/data-quality",
    "Data Quality",
    "badge-check",
    "Incomplete and stale records that need attention",
    "F4:S",
  ),
  reports: p(
    "/reports",
    "Reports & Audit",
    "file-chart-column",
    "Prebuilt and custom reports",
    "F1:M F5:O",
    "reports",
  ),
  baselines: p(
    "/baselines",
    "Baselines & Drift",
    "git-compare",
    "Compare live configuration with approved baselines",
    "G1:O",
  ),
  vulnerabilities: p(
    "/vulnerabilities",
    "Vulnerabilities",
    "shield-alert",
    "Known weaknesses matched to installed versions",
    "G2:O",
  ),
  integrations: p(
    "/integrations",
    "Integrations",
    "plug",
    "Connect directories, monitoring, cloud and chat",
    "D1:M D2:M D3:S D4:S D5:S",
    "admin",
  ),
  users: p(
    "/users",
    "Users & Roles",
    "users",
    "Role-based access by CI type",
    "E1:M D2:M",
    "admin",
  ),
  workflows: p("/workflows", "Workflows", "route", "Automate approvals and notifications", "G3:S"),
  backup: p(
    "/backup",
    "Backup & Restore",
    "database-backup",
    "Backup schedule, history and restore tests",
    "E2:M",
    "admin",
  ),
  tenants: p("/tenants", "Tenants", "building-2", "Separate data by organisation", "E4:O", "admin"),
  security: p(
    "/security",
    "Security & Credentials",
    "lock",
    "Encrypted credential vault and security posture",
    "E5:S",
    "admin",
  ),
  health: p(
    "/health",
    "System Health (HA)",
    "heart-pulse",
    "Cluster nodes and failover",
    "E3:O",
    "admin",
  ),
  settings: p(
    "/settings",
    "Settings",
    "settings",
    "Language, appearance and demo data",
    "G4:O G5:O",
  ),
  governance: p(
    "/governance",
    "Governance Center",
    "landmark",
    "Objectives, ownership, policy, audits and training",
    "H1:M H2:M H3:M H4:M H5:S H6:S",
  ),
} satisfies Record<string, PageMeta>;
export type PageKey = keyof typeof PAGES;

export const NAV_GROUPS: { label: string; items: PageKey[] }[] = [
  { label: "Overview", items: ["dashboard", "setup", "guide"] },
  { label: "Configuration", items: ["cis", "relationships", "ciTypes", "audit"] },
  { label: "Discovery", items: ["importExport", "discovery", "reconciliation", "labels"] },
  {
    label: "Service Management",
    items: ["incidents", "changes", "problems", "services", "serviceMap"],
  },
  {
    label: "Lifecycle & Reports",
    items: ["lifecycle", "licenses", "dataQuality", "reports", "baselines", "vulnerabilities"],
  },
  {
    label: "Administration",
    items: [
      "integrations",
      "users",
      "workflows",
      "backup",
      "tenants",
      "security",
      "health",
      "settings",
    ],
  },
  { label: "Governance", items: ["governance"] },
];
