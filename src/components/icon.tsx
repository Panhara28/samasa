import {
  Activity, AppWindow, ArrowLeftRight, BadgeCheck, BookOpen, Box, Boxes, BrickWallShield, Briefcase, Bug, Building2, Cloud, CloudCog, Cpu, Database, DatabaseBackup, FileChartColumn, Gauge, GitCompare, GitMerge,
  GitPullRequest, HardDrive, HeartPulse, History, KeyRound, Landmark, Laptop, Layers, LayoutDashboard, ListChecks, Lock, Mail, MessageSquare, MonitorCog, Network, Phone, Plug, Printer, QrCode, Radar, RefreshCw, Route, Send,
  Server, Settings, Shapes, ShieldAlert, Siren, Users, Waypoints, Webhook, Wifi, Workflow, type LucideIcon, type LucideProps,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  activity: Activity, "app-window": AppWindow, "arrow-left-right": ArrowLeftRight, "badge-check": BadgeCheck, "book-open": BookOpen, box: Box, boxes: Boxes, "brick-wall-shield": BrickWallShield, briefcase: Briefcase, bug: Bug, "building-2": Building2,
  cloud: Cloud, "cloud-cog": CloudCog, cpu: Cpu, database: Database, "database-backup": DatabaseBackup, "file-chart-column": FileChartColumn, gauge: Gauge, "git-compare": GitCompare, "git-merge": GitMerge, "git-pull-request": GitPullRequest,
  "hard-drive": HardDrive, "heart-pulse": HeartPulse, history: History, "key-round": KeyRound, landmark: Landmark, laptop: Laptop, layers: Layers, "layout-dashboard": LayoutDashboard, "list-checks": ListChecks, lock: Lock, mail: Mail, "message-square": MessageSquare,
  "monitor-cog": MonitorCog, network: Network, phone: Phone, plug: Plug, printer: Printer, "qr-code": QrCode, radar: Radar, "refresh-cw": RefreshCw, route: Route, send: Send, server: Server, settings: Settings, shapes: Shapes,
  "shield-alert": ShieldAlert, siren: Siren, users: Users, waypoints: Waypoints, webhook: Webhook, wifi: Wifi, workflow: Workflow,
};
/** Icons offered when creating a CI type. */
export const TYPE_ICONS = ["server", "monitor-cog", "laptop", "hard-drive", "network", "brick-wall-shield", "database", "app-window", "layers", "briefcase", "cloud", "key-round", "printer", "phone", "wifi", "cpu", "box"];

export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const Cmp = ICONS[name] ?? Box;
  return <Cmp aria-hidden {...props} />;
}
