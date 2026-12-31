export type ISODate = string;

export type CICategory = "Hardware" | "Software" | "Network" | "Service" | "License" | "Cloud";
export type AttributeType = "text" | "number" | "date" | "select" | "boolean" | "ip";
export type AttributeValue = string | number | boolean | null;

export interface AttributeDef {
  key: string;
  label: string;
  type: AttributeType;
  required: boolean;
  options?: string[];
}

export interface CIType {
  id: string;
  name: string;
  icon: string;
  category: CICategory;
  description: string;
  attributes: AttributeDef[];
}

export const CI_STATUSES = ["Active", "In Maintenance", "Retired", "Planned"] as const;
export type CIStatus = (typeof CI_STATUSES)[number];
export const ENVIRONMENTS = ["Prod", "UAT", "Dev"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];
export const LIFECYCLE_STAGES = [
  "Ordered",
  "In Stock",
  "Deployed",
  "Maintenance",
  "Retired",
  "Disposed",
] as const;
export type LifecycleStage = (typeof LIFECYCLE_STAGES)[number];
export const CI_SOURCES = ["Manual", "Import", "Discovery", "VMware", "AWS", "Azure"] as const;
export type CISource = (typeof CI_SOURCES)[number];
export type MonitorHealth = "ok" | "warning" | "critical" | "unknown";

export interface CI {
  id: string;
  name: string;
  typeId: string;
  status: CIStatus;
  environment: Environment;
  ownerId: string | null;
  location: string;
  ipAddress: string;
  tenantId: string;
  lifecycleStage: LifecycleStage;
  purchaseDate: ISODate | null;
  warrantyExpiry: ISODate | null;
  lastSeen: ISODate;
  source: CISource;
  attributes: Record<string, AttributeValue>;
  completenessScore: number;
  tags: string[];
  health: MonitorHealth;
  createdAt: ISODate;
}

export const RELATION_TYPES = [
  "runs_on",
  "connects_to",
  "uses",
  "depends_on",
  "hosted_on",
] as const;
export type RelationType = (typeof RELATION_TYPES)[number];
/** Direction: `sourceId` relies on `targetId` (e.g. app runs_on server). */
export interface Relationship {
  id: string;
  sourceId: string;
  targetId: string;
  type: RelationType;
  tenantId: string;
}

export const AUDIT_ACTIONS = ["create", "update", "delete", "relate"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
/** What an audit event is about: a CI, or one of the things around CIs. */
export const AUDIT_SUBJECTS = [
  "ci",
  "ciType",
  "workflow",
  "problem",
  "haNode",
  "incident",
  "change",
  "service",
  "scan",
  "precedence",
  "license",
  "baseline",
  "vulnerability",
  "integration",
  "apiKey",
  "approval",
  "backup",
  "tenant",
  "credential",
  "user",
  "role",
  "objective",
  "auditSlot",
  "training",
  "policy",
] as const;
export type AuditSubject = (typeof AUDIT_SUBJECTS)[number];
export interface AuditEvent {
  id: string;
  /** The kind of thing that changed. */
  subject: AuditSubject;
  subjectId: string;
  /** Its name when the event was recorded, so a deleted one can still be named. */
  subjectName: string;
  userId: string;
  action: AuditAction;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  timestamp: ISODate;
  /** The tenant of what changed. None for shared things: CI types, workflows, cluster nodes. */
  tenantId?: string;
}

export interface CrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}
export type CrudAction = keyof CrudPermission;
export const CAPABILITIES = [
  "discovery",
  "tickets",
  "approve",
  "reports",
  "admin",
  "governance",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export interface Role {
  id: string;
  name: "Admin" | "CMDB Manager" | "CI Owner" | "Helpdesk" | "Auditor" | "Read-only";
  description: string;
  /** Permission matrix keyed by CI type id. */
  permissions: Record<string, CrudPermission>;
  capabilities: Record<Capability, boolean>;
  /** When true, create/edit/delete applies only to CIs the user owns. */
  ownOnly: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  roleId: string;
  team: string;
  active: boolean;
  source: "Local" | "LDAP";
  lastLogin: ISODate | null;
  /** Does the user work in every tenant, now and later? Then `tenantIds` is ignored and kept empty. */
  allTenants: boolean;
  /** The tenants the user may see and change when not `allTenants`. Empty means none. */
  tenantIds: string[];
}

export const PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const INCIDENT_STATUSES = ["New", "In Progress", "On Hold", "Resolved", "Closed"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export interface Comment {
  id: string;
  userId: string;
  text: string;
  timestamp: ISODate;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: IncidentStatus;
  ciIds: string[];
  assigneeId: string;
  reporterId: string;
  problemId: string | null;
  createdAt: ISODate;
  resolvedAt: ISODate | null;
  comments: Comment[];
  tenantId: string;
}

export const CHANGE_STATES = ["Pending", "Approved", "Rejected", "Implemented"] as const;
export type ChangeState = (typeof CHANGE_STATES)[number];
export interface Change {
  id: string;
  title: string;
  description: string;
  type: "Standard" | "Normal" | "Emergency";
  ciIds: string[];
  impactedCiIds: string[];
  impactedServiceIds: string[];
  riskScore: number;
  state: ChangeState;
  requesterId: string;
  approverId: string | null;
  decisionNote: string | null;
  plannedStart: ISODate;
  plannedEnd: ISODate;
  createdAt: ISODate;
  tenantId: string;
}

export const PROBLEM_STATUSES = ["Open", "Investigating", "Known Error", "Resolved"] as const;
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];
export interface Problem {
  id: string;
  title: string;
  rootCause: string;
  workaround: string;
  status: ProblemStatus;
  priority: Priority;
  ciIds: string[];
  incidentIds: string[];
  ownerId: string;
  createdAt: ISODate;
  tenantId: string;
}

export interface BusinessService {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  criticality: Priority;
  sla: number;
  uptime: number;
  /** The CI representing this service in the relationship graph. */
  ciId: string;
  supportingCiIds: string[];
  art: number;
  tenantId: string;
}

export const SCAN_PROTOCOLS = ["SNMP", "WMI", "SSH", "Agent"] as const;
export type ScanProtocol = (typeof SCAN_PROTOCOLS)[number];
export interface DiscoveredDevice {
  ip: string;
  hostname: string;
  kind: string;
  outcome: "new" | "updated" | "unchanged";
}
export interface ScanRun {
  id: string;
  startedAt: ISODate;
  durationSec: number;
  found: number;
  created: number;
  updated: number;
  status: "Completed" | "Failed";
}
export interface DiscoveryScan {
  id: string;
  name: string;
  protocol: ScanProtocol;
  range: string;
  credentialId: string;
  schedule: "Daily" | "Weekly" | "Cron" | "Manual";
  cron: string;
  enabled: boolean;
  runs: ScanRun[];
  results: DiscoveredDevice[];
  tenantId: string;
}

export interface ConflictField {
  field: string;
  left: string;
  right: string;
}
export interface ReconciliationConflict {
  id: string;
  ciId: string;
  leftSource: CISource;
  rightSource: CISource;
  fields: ConflictField[];
  confidence: number;
  status: "Open" | "Merged" | "Ignored";
  detectedAt: ISODate;
  tenantId: string;
}

export interface License {
  id: string;
  kind: "License" | "Contract";
  name: string;
  vendor: string;
  seatsUsed: number;
  seatsTotal: number;
  costPerYear: number;
  expiry: ISODate;
  ciIds: string[];
  tenantId: string;
}

export interface Baseline {
  id: string;
  name: string;
  ciId: string;
  snapshot: Record<string, string>;
  approvedBy: string;
  createdAt: ISODate;
  tenantId: string;
}
export interface DriftEvent {
  id: string;
  baselineId: string;
  ciId: string;
  field: string;
  expected: string;
  actual: string;
  severity: Priority;
  status: "Open" | "Accepted" | "Reverted";
  detectedAt: ISODate;
  tenantId: string;
}

export interface Vulnerability {
  id: string;
  cve: string;
  title: string;
  cvss: number;
  software: string;
  affectedVersion: string;
  fixedVersion: string;
  affectedCiIds: string[];
  status: "Open" | "Mitigating" | "Patched" | "Risk Accepted";
  publishedAt: ISODate;
}

export interface Integration {
  id: string;
  name: string;
  group: "API" | "Directory" | "Monitoring" | "Virtualization & Cloud" | "Notifications";
  req: string;
  priority: ReqPriority;
  description: string;
  icon: string;
  connected: boolean;
  lastSync: ISODate | null;
  synced: number;
  endpoint: string;
}

export interface ApiKey {
  id: string;
  name: string;
  token: string;
  scope: "read" | "read/write";
  createdAt: ISODate;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "critical" | "success";
  href: string;
  read: boolean;
  timestamp: ISODate;
  /** The tenant the notification is about. None means it is for everyone (backups, for example). */
  tenantId?: string;
}

export interface WorkflowStep {
  id: string;
  kind: "trigger" | "condition" | "notify" | "approve" | "action";
  label: string;
}
export interface Workflow {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  steps: WorkflowStep[];
  runs: number;
  lastRun: ISODate;
}
export interface Approval {
  id: string;
  workflowId: string;
  title: string;
  requesterId: string;
  status: "Pending" | "Approved" | "Rejected";
  createdAt: ISODate;
}

export interface BackupJob {
  id: string;
  startedAt: ISODate;
  type: "Full" | "Incremental";
  sizeMb: number;
  durationSec: number;
  status: "Success" | "Failed";
  restoreTest: "Not tested" | "Passed" | "Failed";
}

export interface Tenant {
  id: string;
  name: string;
  code: string;
  contact: string;
  active: boolean;
}

export interface Credential {
  id: string;
  name: string;
  kind: "SSH key" | "SNMP community" | "WMI account" | "API token" | "Agent token";
  username: string;
  /** Simulated value only - never store real secrets in Phase 0. */
  secret: string;
  rotatedAt: ISODate;
  rotateEveryDays: number;
}

export interface HaNode {
  id: string;
  name: string;
  role: "Primary" | "Standby" | "Witness";
  zone: string;
  status: "Healthy" | "Degraded" | "Offline";
  cpu: number;
  memory: number;
  lagMs: number;
}

export interface Objective {
  id: string;
  title: string;
  due: ISODate;
  done: boolean;
  ownerId: string;
}
export interface AuditSlot {
  id: string;
  quarter: string;
  scope: string;
  date: ISODate;
  auditorId: string;
  status: "Planned" | "In Progress" | "Completed";
  accuracy: number | null;
}
export interface TrainingTeam {
  id: string;
  team: string;
  course: string;
  trained: number;
  total: number;
}
export interface PolicyDoc {
  id: string;
  title: string;
  body: string;
  updatedAt: ISODate;
  updatedBy: string;
}

export interface SavedView {
  id: string;
  name: string;
  query: string;
  /** Who saved it: only they (or an admin) may change or remove it. */
  ownerId: string;
  /** The tenant whose users see it. None: every tenant sees it, so only users of every tenant may set that. */
  tenantId?: string;
}
export interface PrecedenceRule {
  id: string;
  source: CISource;
}

/** One key per collection. Every row has a string `id`, so the service layer stays generic. */
export interface Database {
  ciTypes: CIType[];
  cis: CI[];
  relationships: Relationship[];
  audit: AuditEvent[];
  users: User[];
  roles: Role[];
  incidents: Incident[];
  changes: Change[];
  problems: Problem[];
  services: BusinessService[];
  scans: DiscoveryScan[];
  conflicts: ReconciliationConflict[];
  precedence: PrecedenceRule[];
  licenses: License[];
  baselines: Baseline[];
  drift: DriftEvent[];
  vulnerabilities: Vulnerability[];
  integrations: Integration[];
  apiKeys: ApiKey[];
  notifications: Notification[];
  workflows: Workflow[];
  approvals: Approval[];
  backups: BackupJob[];
  tenants: Tenant[];
  credentials: Credential[];
  haNodes: HaNode[];
  objectives: Objective[];
  auditSlots: AuditSlot[];
  training: TrainingTeam[];
  policies: PolicyDoc[];
  savedViews: SavedView[];
}
export type CollectionKey = keyof Database;

export type ReqPriority = "M" | "S" | "O";
export interface Requirement {
  id: string;
  priority: ReqPriority;
}
