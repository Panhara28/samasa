import { completeness, analyseImpact } from "@/lib/domain";
import type {
  ApiKey,
  Approval,
  AttributeValue,
  AuditEvent,
  Baseline,
  BusinessService,
  CI,
  CISource,
  CIType,
  Change,
  Comment,
  Credential,
  CrudPermission,
  Database,
  DiscoveredDevice,
  DiscoveryScan,
  DriftEvent,
  Environment,
  Incident,
  Integration,
  License,
  LifecycleStage,
  Notification,
  Priority,
  Problem,
  ReconciliationConflict,
  RelationType,
  Relationship,
  Role,
  User,
  Vulnerability,
  Workflow,
} from "@/types";
import { ciTypesSeed } from "./ci-types";
import { createRandom } from "./random";

const DAY = 86_400_000;
const LOCATIONS = [
  "Phnom Penh DC1",
  "Phnom Penh DC2",
  "Siem Reap Branch",
  "Battambang Branch",
  "Sihanoukville Branch",
];
const pad = (n: number, w = 4) => String(n).padStart(w, "0");
const full: CrudPermission = { view: true, create: true, edit: true, delete: true };
const viewOnly: CrudPermission = { view: true, create: false, edit: false, delete: false };

/** Known product versions; vulnerabilities are matched against these exact strings. */
const VERSIONS: Record<string, string[]> = {
  nginx: ["1.24.0", "1.26.1", "1.27.2"],
  "Apache Tomcat": ["9.0.89", "10.1.24"],
  RabbitMQ: ["3.13.2", "4.0.1"],
  Redis: ["7.2.4", "7.4.0"],
  Keycloak: ["24.0.3", "26.0.1"],
  PostgreSQL: ["14.11", "15.6", "16.2"],
  MySQL: ["8.0.36", "8.4.0"],
  Oracle: ["19.22"],
  "SQL Server": ["2019 CU25", "2022 CU12"],
  Cisco: ["IOS-XE 17.9.4", "IOS-XE 17.12.1"],
  Juniper: ["Junos 22.4R3"],
  Aruba: ["AOS-CX 10.13"],
  Fortinet: ["FortiOS 7.4.3", "FortiOS 7.6.0"],
  "Palo Alto": ["PAN-OS 11.1.2"],
  "Check Point": ["R81.20"],
};
const PORTS: Record<string, number> = {
  PostgreSQL: 5432,
  MySQL: 3306,
  Oracle: 1521,
  "SQL Server": 1433,
  nginx: 443,
  "Apache Tomcat": 8080,
  RabbitMQ: 5672,
  Redis: 6379,
  Keycloak: 8443,
};

const SERVICES: {
  name: string;
  description: string;
  criticality: Priority;
  sla: number;
  uptime: number;
}[] = [
  {
    name: "Business Registration Portal",
    description: "Online company registration and renewals",
    criticality: "Critical",
    sla: 99.9,
    uptime: 99.94,
  },
  {
    name: "Payment Gateway",
    description: "Card, bank and QR payment processing",
    criticality: "Critical",
    sla: 99.95,
    uptime: 99.91,
  },
  {
    name: "Document Management",
    description: "Records, e-signing and archiving",
    criticality: "High",
    sla: 99.5,
    uptime: 99.72,
  },
  {
    name: "HR & Payroll",
    description: "Staff records, leave and monthly payroll",
    criticality: "Medium",
    sla: 99,
    uptime: 99.4,
  },
  {
    name: "Customer Support Hub",
    description: "Call centre, ticketing and live chat",
    criticality: "High",
    sla: 99.5,
    uptime: 98.87,
  },
];
const APPS = [
  "portal-web",
  "portal-api",
  "auth-service",
  "payments-api",
  "payments-worker",
  "qr-service",
  "docs-web",
  "docs-api",
  "esign-service",
  "search-api",
  "hr-web",
  "payroll-engine",
  "leave-api",
  "support-desk",
  "chat-gateway",
  "ivr-bridge",
  "notification-service",
  "report-builder",
  "admin-console",
  "audit-logger",
];

export function createSeed(now: Date = new Date()): Database {
  const r = createRandom(20260);
  const t0 = now.getTime();
  const ago = (days: number) => new Date(t0 - days * DAY).toISOString();
  const ahead = (days: number) => new Date(t0 + days * DAY).toISOString();
  const day = (iso: string) => iso.slice(0, 10);
  const typeMap = new Map<string, CIType>(ciTypesSeed.map((t) => [t.id, t]));

  // ── Roles & users ─────────────────────────────────────────────────────────
  const matrix = (fn: (t: CIType) => CrudPermission) =>
    Object.fromEntries(ciTypesSeed.map((t) => [t.id, { ...fn(t) }]));
  const roles: Role[] = [
    {
      id: "admin",
      name: "Admin",
      description: "Full access to every module",
      permissions: matrix(() => full),
      ownOnly: false,
      capabilities: {
        discovery: true,
        tickets: true,
        approve: true,
        reports: true,
        admin: true,
        governance: true,
      },
    },
    {
      id: "manager",
      name: "CMDB Manager",
      description: "Owns CMDB data, discovery and change approval",
      permissions: matrix(() => full),
      ownOnly: false,
      capabilities: {
        discovery: true,
        tickets: true,
        approve: true,
        reports: true,
        admin: false,
        governance: true,
      },
    },
    {
      id: "owner",
      name: "CI Owner",
      description: "Maintains only the CIs they own",
      permissions: matrix(() => ({ view: true, create: false, edit: true, delete: false })),
      ownOnly: true,
      capabilities: {
        discovery: false,
        tickets: true,
        approve: false,
        reports: true,
        admin: false,
        governance: false,
      },
    },
    {
      id: "helpdesk",
      name: "Helpdesk",
      description: "Works tickets; manages workstations",
      permissions: matrix((t) => (t.id === "workstation" ? { ...full, delete: false } : viewOnly)),
      ownOnly: false,
      capabilities: {
        discovery: false,
        tickets: true,
        approve: false,
        reports: false,
        admin: false,
        governance: false,
      },
    },
    {
      id: "auditor",
      name: "Auditor",
      description: "Read access plus reports and governance",
      permissions: matrix(() => viewOnly),
      ownOnly: false,
      capabilities: {
        discovery: false,
        tickets: false,
        approve: false,
        reports: true,
        admin: false,
        governance: true,
      },
    },
    {
      id: "readonly",
      name: "Read-only",
      description: "View configuration data only",
      permissions: matrix((t) => ({ ...viewOnly, view: t.category !== "License" })),
      ownOnly: false,
      capabilities: {
        discovery: false,
        tickets: false,
        approve: false,
        reports: false,
        admin: false,
        governance: false,
      },
    },
  ];
  /** Seed users (by number) who work for the Regional Branches tenant. */
  const REGIONAL_STAFF = new Set([7, 8, 9, 14]);
  const people: [string, string, string][] = [
    ["Sokha Chan", "admin", "Infrastructure"],
    ["Dara Kim", "manager", "Service Management"],
    ["Sreymom Ly", "owner", "Applications"],
    ["Vannak Heng", "helpdesk", "Service Desk"],
    ["Bopha Sok", "auditor", "Governance"],
    ["Rithy Meas", "readonly", "Finance"],
    ["Lina Torres", "owner", "Database"],
    ["Piseth Noun", "owner", "Network"],
    ["Chanthou Keo", "helpdesk", "Service Desk"],
    ["Marcus Webb", "manager", "Infrastructure"],
    ["Sophea Prak", "owner", "Security"],
    ["Kosal Yim", "owner", "Infrastructure"],
    ["Amara Osei", "owner", "Cloud"],
    ["Theary Pich", "helpdesk", "Service Desk"],
    ["Jonas Lind", "auditor", "Governance"],
  ];
  const users: User[] = people.map(([name, roleId, team], i) => ({
    id: `U-${pad(i + 1, 2)}`,
    name,
    email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
    roleId,
    team,
    active: i !== 13,
    source: i % 3 === 0 ? "Local" : "LDAP",
    lastLogin: ago(r.int(0, 20) + r.next()),
    // Admins, managers and auditors work across tenants; the others in one.
    allTenants: ["admin", "manager", "auditor"].includes(roleId),
    tenantIds: ["admin", "manager", "auditor"].includes(roleId)
      ? []
      : [REGIONAL_STAFF.has(i + 1) ? "T-2" : "T-1"],
  }));
  const owners = users.filter((u) => ["owner", "manager", "admin"].includes(u.roleId));
  /** People who may work in a tenant: rows are only given to them (a pick still takes one roll). */
  const inTenant = (list: User[], tenantId: string) =>
    list.filter((u) => u.allTenants || u.tenantIds.includes(tenantId));

  // ── Configuration items ───────────────────────────────────────────────────
  const cis: CI[] = [];
  const byType = new Map<string, CI[]>();
  const add = (
    typeId: string,
    name: string,
    tenantId: string,
    env: Environment,
    attrs: Record<string, AttributeValue>,
    source?: CISource,
  ) => {
    const n = cis.length + 1;
    const dice = r.next();
    const status =
      typeId === "service"
        ? "Active"
        : dice < 0.78
          ? "Active"
          : dice < 0.87
            ? "In Maintenance"
            : dice < 0.95
              ? "Retired"
              : "Planned";
    const stage: LifecycleStage =
      status === "Active"
        ? "Deployed"
        : status === "In Maintenance"
          ? "Maintenance"
          : status === "Retired"
            ? r.pick(["Retired", "Disposed"])
            : r.pick(["Ordered", "In Stock"]);
    const ageDays = r.int(40, 2500);
    const type = typeMap.get(typeId);
    // Leave realistic gaps in optional data so the Data Quality page has work to do.
    for (const attr of type?.attributes ?? [])
      if (!attr.required && r.chance(0.12)) attrs[attr.key] = null;
    const ci: CI = {
      id: `CI-${pad(n)}`,
      name,
      typeId,
      status,
      environment: env,
      tenantId,
      lifecycleStage: stage,
      ownerId: r.chance(0.09) ? null : r.pick(inTenant(owners, tenantId)).id,
      location:
        typeId === "cloud"
          ? "Cloud"
          : r.chance(0.04)
            ? ""
            : tenantId === "T-1"
              ? r.pick(LOCATIONS.slice(0, 2))
              : r.pick(LOCATIONS.slice(2)),
      ipAddress: ["service", "license-ci"].includes(typeId)
        ? ""
        : `10.${tenantId === "T-1" ? 10 : 20}.${Math.floor(n / 250) * 8 + r.int(0, 6)}.${(n % 250) + 2}`,
      purchaseDate: r.chance(0.07) ? null : ago(ageDays),
      warrantyExpiry: r.chance(0.1) ? null : ago(ageDays - 1095 - r.int(0, 700)),
      lastSeen: ago(r.chance(0.12) ? r.int(31, 160) : r.next() * 6),
      source:
        source ??
        (typeId === "vm" ? "VMware" : r.pick(["Manual", "Import", "Discovery", "Discovery"])),
      attributes: attrs,
      completenessScore: 0,
      tags: r.sample(["pci", "critical", "legacy", "dr-site", "public", "internal"], r.int(0, 2)),
      health:
        status !== "Active"
          ? "unknown"
          : r.chance(0.05)
            ? "critical"
            : r.chance(0.11)
              ? "warning"
              : "ok",
      createdAt: ago(Math.min(ageDays, 700)),
    };
    ci.completenessScore = completeness(ci, type);
    cis.push(ci);
    byType.set(typeId, [...(byType.get(typeId) ?? []), ci]);
    return ci;
  };
  const tenantFor = () => (r.chance(0.68) ? "T-1" : "T-2");
  const env = (): Environment => (r.chance(0.62) ? "Prod" : r.chance(0.5) ? "UAT" : "Dev");
  const serial = () => `SN${r.int(100000, 999999)}${r.pick(["A", "B", "C", "X"])}`;
  const times = (n: number, fn: (i: number) => void) => {
    for (let i = 1; i <= n; i++) fn(i);
  };
  const siteCode = (t: string) => (t === "T-1" ? "pnh" : "reg");

  SERVICES.forEach((s, i) =>
    add(
      "service",
      s.name,
      i < 3 ? "T-1" : "T-2",
      "Prod",
      { sla: s.sla, rto: r.int(1, 8), rpo: r.int(1, 4), goLive: day(ago(r.int(300, 1500))) },
      "Manual",
    ),
  );
  times(10, (i) => {
    const t = i <= 6 ? "T-1" : "T-2";
    const v = r.pick(["Fortinet", "Palo Alto", "Check Point"]);
    add("firewall", `${siteCode(t)}-fw-${pad(i, 2)}`, t, "Prod", {
      vendor: v,
      firmware: r.pick(VERSIONS[v]),
      mgmtIp: `10.0.${i}.1`,
      haPair: r.chance(0.6),
    });
  });
  times(26, (i) => {
    const t = i <= 17 ? "T-1" : "T-2";
    const v = r.pick(["Cisco", "Juniper", "Aruba"]);
    add("network", `${siteCode(t)}-sw-${pad(i, 2)}`, t, "Prod", {
      serialNumber: serial(),
      vendor: v,
      firmware: r.pick(VERSIONS[v]),
      ports: r.pick([24, 48]),
      mgmtIp: `10.1.${i}.1`,
    });
  });
  times(10, (i) => {
    const t = i <= 6 ? "T-1" : "T-2";
    const cap = r.pick([100, 200, 400]);
    add("storage", `${siteCode(t)}-san-${pad(i, 2)}`, t, "Prod", {
      serialNumber: serial(),
      capacityTb: cap,
      usedTb: r.int(20, cap - 10),
      raid: r.pick(["RAID 5", "RAID 6", "RAID 10"]),
    });
  });
  times(42, (i) => {
    const t = tenantFor();
    const e = env();
    add("server", `${siteCode(t)}-srv-${pad(i, 3)}`, t, e, {
      serialNumber: serial(),
      model: r.pick(["Dell PowerEdge R760", "HPE DL380 Gen11", "Lenovo SR650 V3"]),
      cpuCores: r.pick([32, 48, 64]),
      ramGb: r.pick([128, 256, 512]),
      rackUnit: `R${r.int(1, 12)}-U${r.int(1, 40)}`,
      os: r.pick(["Ubuntu 24.04", "RHEL 9.4", "Windows Server 2022"]),
    });
  });
  times(74, (i) => {
    const t = tenantFor();
    const e = env();
    add("vm", `${siteCode(t)}-vm-${e.toLowerCase()}-${pad(i, 3)}`, t, e, {
      vcpu: r.pick([2, 4, 8, 16]),
      ramGb: r.pick([4, 8, 16, 32]),
      diskGb: r.pick([80, 160, 500]),
      os: r.pick(["Ubuntu 24.04", "RHEL 9.4", "Windows Server 2022"]),
      hypervisor: r.pick(["VMware ESXi 8", "Hyper-V 2022"]),
      backup: r.chance(0.8),
    });
  });
  times(30, (i) => {
    const t = tenantFor();
    const e = env();
    const engine = r.pick(["PostgreSQL", "PostgreSQL", "MySQL", "Oracle", "SQL Server"]);
    add(
      "database",
      `${siteCode(t)}-db-${engine.toLowerCase().replace(/\W/g, "").slice(0, 5)}-${pad(i, 2)}`,
      t,
      e,
      {
        engine,
        version: r.pick(VERSIONS[engine]),
        port: PORTS[engine],
        sizeGb: r.int(5, 900),
        replicated: r.chance(0.5),
      },
    );
  });
  times(28, (i) => {
    const t = tenantFor();
    const e = env();
    const product = r.pick(["nginx", "Apache Tomcat", "RabbitMQ", "Redis", "Keycloak"]);
    add(
      "middleware",
      `${siteCode(t)}-${product.toLowerCase().replace("apache ", "")}-${pad(i, 2)}`,
      t,
      e,
      { product, version: r.pick(VERSIONS[product]), port: PORTS[product] },
    );
  });
  APPS.forEach((name, i) =>
    (["Prod", "UAT"] as const).forEach((e) => {
      const t = i < 10 || i > 16 ? "T-1" : "T-2";
      add("application", e === "Prod" ? name : `${name}-uat`, t, e, {
        version: `${r.int(1, 5)}.${r.int(0, 12)}.${r.int(0, 9)}`,
        runtime: r.pick(["Node.js 22", "Java 21", ".NET 8", "PHP 8.3"]),
        url: `https://${name}.example.com`,
        repository: `git/${name}`,
        internetFacing: r.chance(0.4),
      });
    }),
  );
  times(24, (i) => {
    const t = tenantFor();
    const p = r.pick(["AWS", "Azure"] as const);
    const k = p === "AWS" ? r.pick(["EC2", "S3", "RDS"]) : r.pick(["Azure VM", "Blob Storage"]);
    add(
      "cloud",
      `${p.toLowerCase()}-${k.toLowerCase().replace("azure ", "").replace(" ", "-")}-${pad(i, 2)}`,
      t,
      env(),
      {
        provider: p,
        resourceType: k,
        region: p === "AWS" ? "ap-southeast-1" : "southeastasia",
        monthlyCost: r.int(20, 900),
      },
      p,
    );
  });
  times(46, (i) => {
    const t = tenantFor();
    add("workstation", `${siteCode(t)}-ws-${pad(i, 3)}`, t, "Prod", {
      serialNumber: serial(),
      model: r.pick(["Dell Latitude 7450", "Lenovo T14 Gen 5", "MacBook Pro 14"]),
      assignedTo: r.pick(users).name,
      encrypted: r.chance(0.85),
      os: r.pick(["Windows 11 23H2", "macOS 15", "Ubuntu 24.04"]),
    });
  });
  const licenceNames = [
    "Microsoft 365 E3",
    "Windows Server DC",
    "VMware vSphere Ent+",
    "Oracle DB SE2",
    "Fortinet UTP",
    "Veeam Backup",
    "JetBrains All",
    "Adobe Acrobat",
    "Zabbix Support",
    "RHEL Premium",
    "Atlassian Cloud",
    "Figma Org",
  ];
  licenceNames.forEach((name, i) =>
    add(
      "license-ci",
      name,
      i % 3 === 2 ? "T-2" : "T-1",
      "Prod",
      {
        vendor: name.split(" ")[0],
        seats: r.pick([25, 50, 100, 250]),
        renewal: day(ahead(r.int(10, 400))),
      },
      "Manual",
    ),
  );

  // ── Relationships (source relies on target, always within one tenant) ─────
  const relationships: Relationship[] = [];
  const edges = new Set<string>();
  const link = (s: CI | undefined, t: CI | undefined, type: RelationType) => {
    if (!s || !t || s.id === t.id || edges.has(`${s.id}>${t.id}`)) return;
    edges.add(`${s.id}>${t.id}`);
    relationships.push({
      id: `REL-${pad(relationships.length + 1)}`,
      sourceId: s.id,
      targetId: t.id,
      type,
      tenantId: s.tenantId,
    });
  };
  const near = (typeId: string, ci: CI): CI | undefined => {
    const pool = (byType.get(typeId) ?? []).filter(
      (c) => c.tenantId === ci.tenantId && c.id !== ci.id,
    );
    const same = pool.filter((c) => c.environment === ci.environment);
    return pool.length ? r.pick(same.length ? same : pool) : undefined;
  };
  const each = (typeId: string, fn: (ci: CI) => void) => (byType.get(typeId) ?? []).forEach(fn);
  const serviceApps: string[][] = [
    ["portal-web", "portal-api", "auth-service", "search-api", "admin-console"],
    ["payments-api", "payments-worker", "qr-service", "auth-service"],
    ["docs-web", "docs-api", "esign-service", "audit-logger", "report-builder"],
    ["hr-web", "payroll-engine", "leave-api"],
    ["support-desk", "chat-gateway", "ivr-bridge", "notification-service"],
  ];
  const appByName = new Map((byType.get("application") ?? []).map((c) => [c.name, c]));
  const serviceCis = byType.get("service") ?? [];
  serviceCis.forEach((s, i) =>
    serviceApps[i].forEach((n) => link(s, appByName.get(n), "depends_on")),
  );
  each("application", (c) => {
    link(c, near("vm", c), "runs_on");
    if (r.chance(0.4)) link(c, near("vm", c), "runs_on");
    link(c, near("database", c), "uses");
    link(c, near("middleware", c), "uses");
    if (r.chance(0.4)) link(c, near("cloud", c), "uses");
    if (r.chance(0.25)) link(c, near("application", c), "depends_on");
  });
  each("database", (c) => {
    link(c, near(r.chance(0.6) ? "vm" : "server", c), "runs_on");
    link(c, near("storage", c), "uses");
  });
  each("middleware", (c) => link(c, near("vm", c), "runs_on"));
  each("vm", (c) => {
    link(c, near("server", c), "hosted_on");
    if (r.chance(0.4)) link(c, near("storage", c), "uses");
    if (r.chance(0.3)) link(c, near("license-ci", c), "uses");
  });
  each("server", (c) => {
    link(c, near("network", c), "connects_to");
    link(c, near("network", c), "connects_to");
    if (r.chance(0.5)) link(c, near("storage", c), "uses");
  });
  each("storage", (c) => link(c, near("network", c), "connects_to"));
  each("network", (c) => link(c, near("firewall", c), "connects_to"));
  each("workstation", (c) => {
    link(c, near("network", c), "connects_to");
    link(c, near("license-ci", c), "uses");
  });
  each("cloud", (c) => link(c, near("firewall", c), "connects_to"));

  const services: BusinessService[] = SERVICES.map((s, i) => {
    const ci = serviceCis[i];
    return {
      id: `SVC-${i + 1}`,
      ...s,
      ownerId: inTenant(owners, ci.tenantId)[(i + 1) % inTenant(owners, ci.tenantId).length].id,
      ciId: ci.id,
      art: i,
      tenantId: ci.tenantId,
      supportingCiIds: relationships.filter((x) => x.sourceId === ci.id).map((x) => x.targetId),
    };
  });

  // ── Tickets ───────────────────────────────────────────────────────────────
  const active = cis.filter((c) => c.status !== "Retired" && c.status !== "Planned");
  const hot = r.sample(
    active.filter((c) => ["application", "database", "server", "network"].includes(c.typeId)),
    9,
  );
  const titles: Record<string, string[]> = {
    application: ["HTTP 502 errors on", "Slow response times on", "Login failures on"],
    database: ["Connection pool exhausted on", "Replication lag on", "Disk almost full on"],
    server: ["Hardware fault reported on", "High CPU on", "Unexpected reboot of"],
    network: ["Packet loss through", "Port flapping on", "Link down on"],
    workstation: ["Device will not boot:", "VPN cannot connect from"],
    vm: ["VM unresponsive:", "Snapshot failure on"],
  };
  const helpdesk = users.filter((u) => ["helpdesk", "owner"].includes(u.roleId));
  const comment = (id: string, text: string, at: string, tenantId: string): Comment => ({
    id,
    userId: r.pick(inTenant(helpdesk, tenantId)).id,
    text,
    timestamp: at,
  });
  const incidents: Incident[] = Array.from({ length: 44 }, (_, i) => {
    const ci = r.chance(0.6) ? r.pick(hot) : r.pick(active);
    const age = i < 8 ? r.next() * 6 : r.int(7, 235);
    const status =
      age < 12
        ? r.pick(["New", "In Progress", "In Progress", "On Hold"] as const)
        : r.chance(0.12)
          ? "In Progress"
          : r.pick(["Resolved", "Closed"] as const);
    const done = status === "Resolved" || status === "Closed";
    const id = `INC-${1001 + i}`;
    return {
      id,
      title: `${r.pick(titles[ci.typeId] ?? ["Service degraded on"])} ${ci.name}`,
      description: `Reported through the service desk. Users at ${ci.location || "an unknown site"} are affected. Monitoring shows the issue started shortly before the ticket was raised.`,
      priority: r.pick(["Critical", "High", "High", "Medium", "Medium", "Low"] as const),
      status,
      ciIds: [ci.id],
      assigneeId: r.pick(inTenant(helpdesk, ci.tenantId)).id,
      reporterId: r.pick(inTenant(users, ci.tenantId)).id,
      problemId: null,
      createdAt: ago(age),
      resolvedAt: done ? ago(Math.max(0, age - r.int(1, 6))) : null,
      comments: [
        comment(
          `${id}-c1`,
          "Acknowledged. Checking recent changes on this CI.",
          ago(age * 0.95),
          ci.tenantId,
        ),
        ...(done
          ? [
              comment(
                `${id}-c2`,
                "Fix applied and confirmed with the reporter.",
                ago(Math.max(0, age - 1)),
                ci.tenantId,
              ),
            ]
          : []),
      ],
      tenantId: ci.tenantId,
    };
  }).sort((x, y) => y.createdAt.localeCompare(x.createdAt));

  const causes = [
    "Memory leak in connection handler",
    "Firmware bug under high throughput",
    "Undersized database volume",
    "Expired internal certificate",
    "Misconfigured failover timer",
  ];
  const problems: Problem[] = [...hot, ...r.sample(active, 3)].slice(0, 10).map((ci, i) => {
    const linked = incidents.filter((x) => x.ciIds.includes(ci.id));
    const id = `PRB-${301 + i}`;
    linked.forEach((x) => {
      x.problemId = id;
    });
    return {
      id,
      title: `Recurring issue on ${ci.name}`,
      rootCause: i % 3 === 0 ? "" : r.pick(causes),
      workaround: "Restart the affected component and monitor for 30 minutes.",
      status: (["Open", "Investigating", "Known Error", "Resolved"] as const)[i % 4],
      priority: r.pick(["High", "Medium", "Critical"] as const),
      ciIds: [ci.id],
      incidentIds: linked.map((x) => x.id),
      ownerId: r.pick(inTenant(owners, ci.tenantId)).id,
      createdAt: ago(r.int(5, 120)),
      tenantId: ci.tenantId,
    };
  });

  const changeTitles = [
    "Patch operating system on",
    "Upgrade firmware on",
    "Increase storage for",
    "Migrate to new host:",
    "Rotate certificates on",
    "Version upgrade for",
  ];
  const changes: Change[] = Array.from({ length: 20 }, (_, i) => {
    const ci = r.pick(
      active.filter((c) =>
        ["server", "vm", "database", "network", "application", "firewall"].includes(c.typeId),
      ),
    );
    const type = r.pick(["Standard", "Normal", "Normal", "Emergency"] as const);
    const impact = analyseImpact([ci.id], cis, relationships, services, type);
    const state =
      i < 6
        ? "Pending"
        : r.pick(["Approved", "Approved", "Rejected", "Implemented", "Implemented"] as const);
    const start = state === "Implemented" || state === "Rejected" ? -r.int(3, 60) : r.int(1, 21);
    return {
      id: `CHG-${2001 + i}`,
      title: `${r.pick(changeTitles)} ${ci.name}`,
      description:
        "Planned work with rollback steps documented in the runbook. Maintenance window agreed with the service owner.",
      type,
      ciIds: [ci.id],
      impactedCiIds: impact.upstream.map((n) => n.id),
      impactedServiceIds: impact.services.map((s) => s.id),
      riskScore: impact.riskScore,
      state,
      requesterId: r.pick(inTenant(owners, ci.tenantId)).id,
      approverId: state === "Pending" ? null : users[1].id,
      decisionNote:
        state === "Rejected" ? "Overlaps with the month-end freeze. Please reschedule." : null,
      plannedStart: ahead(start),
      plannedEnd: ahead(start + 0.15),
      createdAt: ago(r.int(1, 10) + Math.max(0, -start)),
      tenantId: ci.tenantId,
    };
  });

  // ── Audit trail ───────────────────────────────────────────────────────────
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const audit: AuditEvent[] = Array.from({ length: 210 }, (_, i) => {
    const ci = r.pick(cis);
    const action = r.pick([
      "update",
      "update",
      "update",
      "update",
      "create",
      "relate",
      "delete",
    ] as const);
    const base = {
      id: `AUD-${pad(i + 1)}`,
      subject: "ci" as const,
      subjectId: ci.id,
      subjectName: ci.name,
      userId: r.pick(users.slice(0, 12)).id,
      timestamp: ago(Math.pow(r.next(), 2) * 90),
      tenantId: ci.tenantId,
    };
    if (action === "create")
      return { ...base, action, field: null, oldValue: null, newValue: ci.name };
    if (action === "delete")
      return {
        ...base,
        action,
        subjectId: `CI-9${pad(i, 3)}`,
        subjectName: `${siteCode(ci.tenantId)}-old-${pad(i, 3)}`,
        field: null,
        oldValue: `${siteCode(ci.tenantId)}-old-${pad(i, 3)}`,
        newValue: null,
      };
    if (action === "relate") {
      const rel = relationships.find((x) => x.sourceId === ci.id);
      const target = cis.find((c) => c.id === rel?.targetId);
      return {
        ...base,
        action,
        field: rel?.type ?? "depends_on",
        oldValue: null,
        newValue: target?.name ?? "unlinked CI",
      };
    }
    const f = r.pick(["status", "owner", "ipAddress", "location", "environment"] as const);
    const values: Record<typeof f, [string, string]> = {
      status: [ci.status === "Active" ? "Planned" : "Active", ci.status],
      owner: [r.pick(owners).name, userName.get(ci.ownerId ?? "") ?? "Unassigned"],
      ipAddress: [`10.99.${r.int(1, 9)}.${r.int(2, 250)}`, ci.ipAddress || "10.0.0.10"],
      location: ["Staging Room", ci.location || "Phnom Penh DC1"],
      environment: [ci.environment === "Dev" ? "UAT" : "Dev", ci.environment],
    };
    return { ...base, action, field: f, oldValue: values[f][0], newValue: values[f][1] };
  });
  // Most completed changes were followed by an update to the CI record, as the policy asks.
  changes
    .filter((c) => c.state === "Implemented")
    .forEach((c, i) => {
      const ci = cis.find((x) => x.id === c.ciIds[0]);
      if (i % 5 === 4 || !ci) return;
      audit.push({
        id: `AUD-C${pad(i + 1, 3)}`,
        subject: "ci",
        subjectId: ci.id,
        subjectName: ci.name,
        userId: c.requesterId,
        action: "update",
        field: "lifecycleStage",
        oldValue: "Maintenance",
        newValue: ci.lifecycleStage,
        timestamp: new Date(new Date(c.plannedEnd).getTime() + 5 * 3_600_000).toISOString(),
        tenantId: ci.tenantId,
      });
    });
  audit.sort((x, y) => y.timestamp.localeCompare(x.timestamp));

  // ── Discovery & reconciliation ────────────────────────────────────────────
  const credentials: Credential[] = [
    {
      id: "CR-1",
      name: "linux-discovery",
      kind: "SSH key",
      username: "svc-cmdb",
      secret: "demo-ssh-key-not-real",
      rotatedAt: ago(22),
      rotateEveryDays: 90,
    },
    {
      id: "CR-2",
      name: "network-snmp-v3",
      kind: "SNMP community",
      username: "cmdb-ro",
      secret: "demo-snmp-not-real",
      rotatedAt: ago(81),
      rotateEveryDays: 90,
    },
    {
      id: "CR-3",
      name: "windows-wmi",
      kind: "WMI account",
      username: "CORP\\svc-wmi",
      secret: "demo-wmi-not-real",
      rotatedAt: ago(130),
      rotateEveryDays: 90,
    },
    {
      id: "CR-4",
      name: "agent-enrolment",
      kind: "Agent token",
      username: "agent",
      secret: "demo-agent-not-real",
      rotatedAt: ago(9),
      rotateEveryDays: 60,
    },
    {
      id: "CR-5",
      name: "vcenter-api",
      kind: "API token",
      username: "cmdb@vsphere",
      secret: "demo-api-not-real",
      rotatedAt: ago(44),
      rotateEveryDays: 180,
    },
  ];
  const devices = (tenant: string, kinds: string[]): DiscoveredDevice[] =>
    r
      .sample(
        cis.filter((c) => c.tenantId === tenant && kinds.includes(c.typeId)),
        8,
      )
      .map((c, i) => ({
        ip: c.ipAddress,
        hostname: c.name,
        kind: typeMap.get(c.typeId)?.name ?? c.typeId,
        outcome: i === 0 ? "updated" : "unchanged",
      }));
  const scanDefs: [
    string,
    DiscoveryScan["protocol"],
    string,
    string,
    DiscoveryScan["schedule"],
    string,
    string[],
  ][] = [
    ["DC1 server sweep", "SSH", "10.10.0.0/22", "CR-1", "Daily", "T-1", ["server", "vm"]],
    ["Core network", "SNMP", "10.10.0.0/20", "CR-2", "Daily", "T-1", ["network", "firewall"]],
    ["Windows estate", "WMI", "10.10.4.0/23", "CR-3", "Weekly", "T-1", ["vm", "workstation"]],
    ["Branch offices", "SNMP", "10.20.0.0/21", "CR-2", "Weekly", "T-2", ["network", "server"]],
    ["Endpoint agents", "Agent", "10.20.0.0/16", "CR-4", "Cron", "T-2", ["workstation"]],
  ];
  const scans: DiscoveryScan[] = scanDefs.map(
    ([name, protocol, range, credentialId, schedule, tenantId, kinds], i) => ({
      id: `SCN-${i + 1}`,
      name,
      protocol,
      range,
      credentialId,
      schedule,
      cron: schedule === "Cron" ? "0 */6 * * *" : "",
      enabled: i !== 2,
      tenantId,
      results: devices(tenantId, kinds),
      runs: Array.from({ length: 6 }, (_, k) => ({
        id: `SCN-${i + 1}-R${6 - k}`,
        startedAt: ago(k * (schedule === "Weekly" ? 7 : 1) + r.next()),
        durationSec: r.int(40, 400),
        found: r.int(18, 90),
        created: r.int(0, 3),
        updated: r.int(0, 9),
        status: i === 2 && k === 0 ? "Failed" : "Completed",
      })),
    }),
  );
  const conflicts: ReconciliationConflict[] = r
    .sample(
      cis.filter((c) => ["server", "vm", "network", "cloud"].includes(c.typeId)),
      9,
    )
    .map((ci, i) => {
      const right: CISource = ci.source === "Discovery" ? "Import" : "Discovery";
      return {
        id: `CNF-${pad(i + 1, 3)}`,
        ciId: ci.id,
        leftSource: ci.source,
        rightSource: right,
        confidence: r.int(72, 99),
        status: "Open",
        detectedAt: ago(r.next() * 14),
        tenantId: ci.tenantId,
        fields: [
          { field: "name", left: ci.name, right: `${ci.name}.corp.local` },
          {
            field: "ipAddress",
            left: ci.ipAddress,
            right: ci.ipAddress.replace(/\d+$/, (n) => String((Number(n) % 250) + 3)),
          },
          { field: "location", left: ci.location || "(empty)", right: r.pick(LOCATIONS) },
          {
            field: "environment",
            left: ci.environment,
            right: ci.environment === "Prod" ? "UAT" : "Prod",
          },
        ],
      };
    });

  // ── Licences, baselines, vulnerabilities ──────────────────────────────────
  const vendors: [string, string, License["kind"]][] = [
    ...licenceNames.map((n): [string, string, License["kind"]] => [n, n.split(" ")[0], "License"]),
    ["Cisco SmartNet", "Cisco", "Contract"],
    ["HPE Foundation Care", "HPE", "Contract"],
    ["Dell ProSupport", "Dell", "Contract"],
    ["DC1 colocation", "DataCore Asia", "Contract"],
    ["Internet transit", "MekongNet", "Contract"],
    ["Slack Business+", "Slack", "License"],
    ["Tenable Nessus", "Tenable", "License"],
    ["SQL Server Std", "Microsoft", "License"],
    ["CrowdStrike Falcon", "CrowdStrike", "License"],
    ["Zoom Workplace", "Zoom", "License"],
    ["UPS maintenance", "Schneider", "Contract"],
    ["Generator service", "PowerGen", "Contract"],
    ["GitHub Enterprise", "GitHub", "License"],
  ];
  const expiries = [12, 26, 41, 55, 74, 88, -6];
  const licenses: License[] = vendors.map(([name, vendor, kind], i) => {
    const tenantId =
      i < licenceNames.length ? (i % 3 === 2 ? "T-2" : "T-1") : i % 4 === 3 ? "T-2" : "T-1";
    const total = kind === "Contract" ? r.int(4, 40) : r.pick([25, 50, 100, 250]);
    const ci = byType.get("license-ci")?.[i];
    return {
      id: `LIC-${pad(i + 1, 3)}`,
      kind,
      name,
      vendor,
      seatsTotal: total,
      seatsUsed: Math.min(total + 3, Math.round(total * (0.45 + r.next() * 0.6))),
      costPerYear: r.int(8, 600) * 100,
      expiry: i < expiries.length ? ahead(expiries[i]) : ahead(r.int(95, 700)),
      ciIds: ci
        ? [ci.id, ...relationships.filter((x) => x.targetId === ci.id).map((x) => x.sourceId)]
        : [],
      tenantId,
    };
  });
  const baselines: Baseline[] = [];
  const drift: DriftEvent[] = [];
  r.sample(
    active.filter((c) =>
      ["server", "database", "firewall", "network", "middleware"].includes(c.typeId),
    ),
    12,
  ).forEach((ci, i) => {
    const snapshot: Record<string, string> = Object.fromEntries(
      Object.entries(ci.attributes)
        .filter(([, v]) => v !== null)
        .map(([k, v]) => [k, String(v)]),
    );
    const id = `BSL-${pad(i + 1, 2)}`;
    const key = ["version", "firmware", "ramGb", "port"].find((k) => snapshot[k]);
    if (i < 8 && key) {
      const actual = snapshot[key];
      const n = Number(actual);
      const expected =
        Number.isFinite(n) && key !== "version"
          ? String(key === "ramGb" ? n / 2 : n + 1)
          : `${actual} (approved build)`;
      snapshot[key] = expected;
      drift.push({
        id: `DRF-${pad(i + 1, 2)}`,
        baselineId: id,
        ciId: ci.id,
        field: key,
        expected,
        actual,
        severity: r.pick(["High", "Medium", "Low", "Critical"] as const),
        status: "Open",
        detectedAt: ago(r.next() * 20),
        tenantId: ci.tenantId,
      });
    }
    baselines.push({
      id,
      name: `${ci.name} golden config`,
      ciId: ci.id,
      snapshot,
      approvedBy: users[1].id,
      createdAt: ago(r.int(30, 200)),
      tenantId: ci.tenantId,
    });
  });
  const weakness = [
    "Remote code execution",
    "Privilege escalation",
    "Denial of service",
    "Information disclosure",
    "Authentication bypass",
    "Request smuggling",
    "Memory corruption",
  ];
  const combos = Object.entries(VERSIONS).flatMap(([product, versions]) =>
    versions.map((v) => ({ product, v })),
  );
  const match = (product: string, v: string) =>
    cis
      .filter(
        (c) =>
          c.status !== "Retired" &&
          [c.attributes.product, c.attributes.engine, c.attributes.vendor].includes(product) &&
          [c.attributes.version, c.attributes.firmware].includes(v),
      )
      .map((c) => c.id);
  const vulnerabilities: Vulnerability[] = Array.from({ length: 30 }, (_, i) => {
    const { product, v } = combos[i % combos.length];
    return {
      id: `VUL-${pad(i + 1, 3)}`,
      cve: `SIM-CVE-2026-${pad(i + 1)}`,
      title: `${r.pick(weakness)} in ${product}`,
      cvss: Math.round((3.5 + r.next() * 6.4) * 10) / 10,
      software: product,
      affectedVersion: v,
      fixedVersion: "Next vendor release",
      affectedCiIds: match(product, v),
      status: r.pick(["Open", "Open", "Open", "Mitigating", "Risk Accepted"] as const),
      publishedAt: ago(r.int(2, 160)),
    };
  });

  // ── Platform ──────────────────────────────────────────────────────────────
  const integ = (
    id: string,
    name: string,
    group: Integration["group"],
    req: string,
    priority: Integration["priority"],
    icon: string,
    description: string,
    connected: boolean,
    synced: number,
    endpoint: string,
  ): Integration => ({
    id,
    name,
    group,
    req,
    priority,
    icon,
    description,
    connected,
    synced,
    endpoint,
    lastSync: connected ? ago(r.next() * 0.8) : null,
  });
  const integrations: Integration[] = [
    integ(
      "rest",
      "REST API",
      "API",
      "D1",
      "M",
      "webhook",
      "Programmatic access to CIs and relationships",
      true,
      1840,
      "https://cmdb.example.com/api/v1",
    ),
    integ(
      "ldap",
      "Active Directory / LDAP",
      "Directory",
      "D2",
      "M",
      "users",
      "Sync users and map groups to roles",
      true,
      11,
      "ldaps://ad.example.com",
    ),
    integ(
      "zabbix",
      "Zabbix",
      "Monitoring",
      "D3",
      "S",
      "activity",
      "Pull host health onto CIs",
      true,
      212,
      "https://zabbix.example.com",
    ),
    integ(
      "nagios",
      "Nagios",
      "Monitoring",
      "D3",
      "S",
      "heart-pulse",
      "Service check status",
      false,
      0,
      "https://nagios.example.com",
    ),
    integ(
      "prometheus",
      "Prometheus",
      "Monitoring",
      "D3",
      "S",
      "gauge",
      "Alertmanager status and metrics",
      true,
      96,
      "https://prom.example.com",
    ),
    integ(
      "vmware",
      "VMware vCenter",
      "Virtualization & Cloud",
      "D4",
      "S",
      "boxes",
      "Import virtual machines and hosts",
      true,
      74,
      "https://vcenter.example.com",
    ),
    integ(
      "hyperv",
      "Hyper-V",
      "Virtualization & Cloud",
      "D4",
      "S",
      "box",
      "Import Hyper-V guests",
      false,
      0,
      "hyperv.example.com",
    ),
    integ(
      "aws",
      "AWS",
      "Virtualization & Cloud",
      "D4",
      "S",
      "cloud",
      "EC2, RDS and S3 inventory",
      true,
      14,
      "ap-southeast-1",
    ),
    integ(
      "azure",
      "Microsoft Azure",
      "Virtualization & Cloud",
      "D4",
      "S",
      "cloud-cog",
      "VMs and Blob Storage inventory",
      true,
      10,
      "southeastasia",
    ),
    integ(
      "email",
      "Email (SMTP)",
      "Notifications",
      "D5",
      "S",
      "mail",
      "Approval and expiry emails",
      true,
      320,
      "smtp.example.com",
    ),
    integ(
      "telegram",
      "Telegram",
      "Notifications",
      "D5",
      "S",
      "send",
      "Alerts to an operations channel",
      true,
      88,
      "@cmdb_alerts_demo",
    ),
    integ(
      "teams",
      "Microsoft Teams",
      "Notifications",
      "D5",
      "S",
      "message-square",
      "Change approvals in Teams",
      false,
      0,
      "IT Operations",
    ),
  ];
  const apiKeys: ApiKey[] = [
    {
      id: "KEY-1",
      name: "Monitoring bridge",
      token: "cmdb_demo_7f2a91c4",
      scope: "read",
      createdAt: ago(60),
    },
    {
      id: "KEY-2",
      name: "Import pipeline",
      token: "cmdb_demo_c01d55be",
      scope: "read/write",
      createdAt: ago(18),
    },
  ];
  const openInc =
    incidents.filter((x) => x.priority === "Critical" && !x.resolvedAt)[0] ?? incidents[0];
  // Drift is counted per tenant, so the notification can belong to one.
  const driftTenant = drift[0]?.tenantId ?? "T-1";
  const driftHere = drift.filter((d) => d.tenantId === driftTenant);
  const notifications: Notification[] = [
    {
      id: "N-1",
      title: "Critical incident",
      body: openInc.title,
      severity: "critical",
      href: `/incidents?id=${openInc.id}`,
      read: false,
      timestamp: ago(0.03),
      tenantId: openInc.tenantId,
    },
    {
      id: "N-2",
      title: "Change awaiting approval",
      body: changes[0].title,
      severity: "warning",
      href: `/changes?id=${changes[0].id}`,
      read: false,
      timestamp: ago(0.12),
      tenantId: changes[0].tenantId,
    },
    {
      id: "N-3",
      title: "Licence expiring soon",
      body: `${licenses[0].name} expires in 12 days`,
      severity: "warning",
      href: "/licenses",
      read: false,
      timestamp: ago(0.4),
      tenantId: licenses[0].tenantId,
    },
    {
      id: "N-4",
      title: "Configuration drift detected",
      body: `${driftHere.length} CIs differ from baseline`,
      severity: "warning",
      href: "/baselines",
      read: false,
      timestamp: ago(0.9),
      tenantId: driftTenant,
    },
    {
      id: "N-5",
      title: "Scan completed",
      body: "DC1 server sweep finished",
      severity: "success",
      href: "/discovery",
      read: true,
      timestamp: ago(1.2),
      tenantId: scans.find((s) => s.name === "DC1 server sweep")?.tenantId,
    },
    {
      id: "N-6",
      title: "Backup completed",
      body: "Full backup verified",
      severity: "success",
      href: "/backup",
      read: true,
      timestamp: ago(2),
    },
  ];
  const wf = (
    id: string,
    name: string,
    description: string,
    enabled: boolean,
    steps: [Workflow["steps"][number]["kind"], string][],
    runs: number,
  ): Workflow => ({
    id,
    name,
    description,
    enabled,
    runs,
    lastRun: ago(r.next() * 9),
    steps: steps.map(([kind, label], i) => ({ id: `${id}-${i}`, kind, label })),
  });
  const workflows: Workflow[] = [
    wf(
      "WF-1",
      "New CI approval",
      "Keeps unreviewed records out of production",
      true,
      [
        ["trigger", "New CI created"],
        ["notify", "Notify owner"],
        ["approve", "CMDB Manager approves"],
        ["action", "Set status to Active"],
      ],
      64,
    ),
    wf(
      "WF-2",
      "High-risk change",
      "Extra sign-off when the risk score is 70 or more",
      true,
      [
        ["trigger", "Change submitted"],
        ["condition", "Risk score at least 70"],
        ["approve", "Service owner approves"],
        ["approve", "CMDB Manager approves"],
      ],
      12,
    ),
    wf(
      "WF-3",
      "Licence renewal",
      "Starts renewal 60 days before expiry",
      true,
      [
        ["trigger", "Licence expires in 60 days"],
        ["notify", "Email contract owner"],
        ["action", "Create renewal task"],
      ],
      9,
    ),
    wf(
      "WF-4",
      "Retire CI",
      "Confirms there are no dependants before retirement",
      false,
      [
        ["trigger", "Status set to Retired"],
        ["condition", "No upstream dependants"],
        ["approve", "CI owner approves"],
        ["action", "Archive record"],
      ],
      21,
    ),
  ];
  const approvals: Approval[] = r.sample(cis, 7).map((ci, i) => ({
    id: `APR-${i + 1}`,
    workflowId: i % 3 === 2 ? "WF-4" : "WF-1",
    title: `${i % 3 === 2 ? "Retire" : "Approve new CI"} ${ci.name}`,
    requesterId: r.pick(users).id,
    status: i < 5 ? "Pending" : "Approved",
    createdAt: ago(r.next() * 8),
  }));

  return {
    ciTypes: structuredClone(ciTypesSeed),
    cis,
    relationships,
    audit,
    users,
    roles,
    incidents,
    changes,
    problems,
    services,
    scans,
    conflicts,
    precedence: (["Manual", "Discovery", "VMware", "AWS", "Azure", "Import"] as const).map(
      (source, i) => ({ id: `PR-${i + 1}`, source }),
    ),
    licenses,
    baselines,
    drift,
    vulnerabilities,
    integrations,
    apiKeys,
    notifications,
    workflows,
    approvals,
    backups: Array.from({ length: 14 }, (_, i) => ({
      id: `BKP-${pad(140 - i, 3)}`,
      startedAt: ago(i + 0.4),
      type: i % 7 === 0 ? "Full" : "Incremental",
      sizeMb: i % 7 === 0 ? r.int(4200, 4800) : r.int(120, 480),
      durationSec: r.int(40, 900),
      status: i === 5 ? "Failed" : "Success",
      restoreTest: i === 7 ? "Passed" : "Not tested",
    })),
    tenants: [
      { id: "T-1", name: "Head Office", code: "HQ", contact: "hq-it@example.com", active: true },
      {
        id: "T-2",
        name: "Regional Branches",
        code: "REG",
        contact: "branch-it@example.com",
        active: true,
      },
    ],
    credentials,
    haNodes: [
      {
        id: "HA-1",
        name: "cmdb-node-a",
        role: "Primary",
        zone: "Phnom Penh DC1",
        status: "Healthy",
        cpu: 34,
        memory: 58,
        lagMs: 0,
      },
      {
        id: "HA-2",
        name: "cmdb-node-b",
        role: "Standby",
        zone: "Phnom Penh DC2",
        status: "Healthy",
        cpu: 12,
        memory: 49,
        lagMs: 18,
      },
      {
        id: "HA-3",
        name: "cmdb-witness",
        role: "Witness",
        zone: "Siem Reap Branch",
        status: "Healthy",
        cpu: 3,
        memory: 21,
        lagMs: 42,
      },
    ],
    objectives: [
      ["Publish the CMDB scope statement", true, -40],
      ["Reach 95% CI ownership coverage", false, 30],
      ["Cut unplanned change failures by 25%", false, 75],
      ["Complete first quarterly audit", true, -12],
      ["Integrate monitoring with all Prod CIs", false, 50],
      ["Data quality score above 90", false, 90],
    ].map(([title, done, d], i) => ({
      id: `OBJ-${i + 1}`,
      title: String(title),
      done: Boolean(done),
      due: ahead(Number(d)),
      ownerId: owners[i].id,
    })),
    auditSlots: [0, 1, 2, 3].map((i) => {
      const d = new Date(t0 + (i - 1) * 91 * DAY);
      return {
        id: `QA-${i + 1}`,
        quarter: `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`,
        scope: [
          "Servers & storage",
          "Network devices",
          "Applications & databases",
          "Workstations & licences",
        ][i],
        date: d.toISOString(),
        auditorId: i % 2 ? "U-15" : "U-05",
        status: i === 0 ? "Completed" : i === 1 ? "In Progress" : "Planned",
        accuracy: i === 0 ? 93 : null,
      };
    }),
    training: [
      ["Infrastructure", "CMDB fundamentals", 7, 8],
      ["Service Desk", "Linking CIs to tickets", 9, 14],
      ["Applications", "Ownership duties", 5, 11],
      ["Network", "Discovery & reconciliation", 4, 5],
      ["Governance", "Audit & reporting", 3, 3],
    ].map(([team, course, trained, total], i) => ({
      id: `TR-${i + 1}`,
      team: String(team),
      course: String(course),
      trained: Number(trained),
      total: Number(total),
    })),
    policies: [
      {
        id: "POL-1",
        title: "CMDB scope",
        body: "In scope: all production and UAT servers, network devices, databases, applications and cloud resources.\n\nOut of scope: consumables, peripherals under USD 100 and personal devices.",
        updatedAt: ago(33),
        updatedBy: "U-02",
      },
      {
        id: "POL-2",
        title: "Data policy",
        body: "Every CI must have an owner, a location and a lifecycle stage.\n\nRecords not seen for 30 days are flagged as stale. Owners must review them within 10 working days.",
        updatedAt: ago(20),
        updatedBy: "U-05",
      },
      {
        id: "POL-3",
        title: "Update process",
        body: "Configuration changes need an approved change request. CI records must be updated within 2 working days of implementation.",
        updatedAt: ago(11),
        updatedBy: "U-02",
      },
    ],
    savedViews: [
      // Shared with every tenant (no tenantId); the guide's practice opens "Unowned CIs".
      { id: "SV-1", name: "Production servers", query: "type=server&env=Prod", ownerId: "U-01" },
      { id: "SV-2", name: "In maintenance", query: "status=In+Maintenance", ownerId: "U-01" },
      { id: "SV-3", name: "Unowned CIs", query: "owner=none", ownerId: "U-01" },
    ],
  };
}
