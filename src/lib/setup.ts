import { isFormulaLike, personRef, toCsv } from "@/lib/export";
import { ciTypesSeed } from "@/lib/mock/ci-types";
import type { PageKey } from "@/lib/nav";
import type { Database } from "@/types";

/**
 * The first-setup journey: what to fill in, in which order, and why.
 * `check` reads the live data, so a task ticks itself. Tasks without it are about looking, and people tick them by hand.
 */
export interface SetupTask {
  id: string;
  page: Exclude<PageKey, "guide" | "setup">;
  href?: string;
  title: string;
  need: "Required" | "Recommended" | "Optional";
  why: string;
  after: string[];
  steps: string[];
  example?: [string, string][];
  result: string;
  practiceFile?: boolean;
  check?: (db: Database, startedAt: string) => boolean;
}
export interface SetupPhase {
  title: string;
  goal: string;
  tasks: SetupTask[];
}

const DEFAULT_ORDER = "Manual,Discovery,VMware,AWS,Azure,Import";
const TYPES = JSON.stringify(ciTypesSeed);
const live = (db: Database) => db.cis.filter((c) => c.status !== "Retired");

export const PHASES: SetupPhase[] = [
  {
    title: "People and rules",
    goal: "Every record needs an owner, so people come before equipment.",
    tasks: [
      {
        id: "display",
        page: "settings",
        title: "Choose your language and theme",
        need: "Optional",
        after: [],
        why: "It only changes how the system looks to you, so you can do it at any time.",
        steps: ["Pick English or Khmer.", "Pick Dark, Light or System."],
        result: "Your choice is saved in this browser. Other people choose their own.",
      },
      {
        id: "tenant",
        page: "tenants",
        title: "Add your branches",
        need: "Optional",
        after: [],
        why: "A tenant keeps one organisation's records apart from another's. You already have one called Head Office. Skip this if you are a single organisation.",
        steps: [
          "Select Add tenant.",
          "Enter the name and short code.",
          "Select Add tenant to save.",
        ],
        example: [
          ["Name", "Regional Branch"],
          ["Short code", "REG"],
        ],
        result:
          "The tenant menu in the header can now switch between the two. Records you add from here belong to the tenant you have chosen there.",
        check: (db) => db.tenants.length > 1,
      },
      {
        id: "users",
        page: "users",
        title: "Add the people who will help",
        need: "Required",
        after: [],
        why: "You are the only user so far. Later steps ask for an owner, an assignee and an approver, and those lists come from here.",
        steps: [
          "Select Add user.",
          "Add one CMDB Manager, who looks after the whole database.",
          "Add one CI Owner, who looks after their own equipment.",
        ],
        example: [
          ["First person", "Dara Kim, dara@example.com, CMDB Manager"],
          ["Second person", "Lina Torres, lina@example.com, CI Owner"],
        ],
        result:
          "Both names now appear in every owner and assignee list. Their role decides what they can see and change.",
        check: (db) => db.users.filter((u) => u.active).length >= 3,
      },
      {
        id: "policy",
        page: "governance",
        href: "/governance?tab=policy",
        title: "Agree what you will track",
        need: "Recommended",
        after: [],
        why: "Without a clear scope, people add everything or nothing. Decide before you load any data.",
        steps: [
          "Read the CMDB scope text.",
          "Change it to suit your organisation. One sentence is enough.",
          "Select Save.",
        ],
        example: [["Add this line", "We start with the Online Shop and everything it runs on."]],
        result:
          "The policy now shows your name and today's date. It is the rule you point to when someone asks whether something belongs here.",
        check: (db, at) => db.policies.some((p) => p.updatedAt > at),
      },
    ],
  },
  {
    title: "Types of equipment",
    goal: "The type decides which fields the form shows, so set it before you add records.",
    tasks: [
      {
        id: "types",
        page: "ciTypes",
        title: "Check the CI types and fields",
        need: "Recommended",
        after: [],
        why: "Twelve common types are ready, such as Physical Server and Database. Adding a field later means going back to fill it in on every record.",
        steps: [
          "Select Physical Server and look at its attributes.",
          "Select Add attribute and name it Asset tag.",
          "Leave Required off.",
          "Select Save type.",
        ],
        example: [
          ["Attribute", "Asset tag"],
          ["Field type", "Text"],
          ["Required", "Off"],
        ],
        result: "The Add CI form for a server now has an Asset tag field. No coding was needed.",
        check: (db) => JSON.stringify(db.ciTypes) !== TYPES,
      },
    ],
  },
  {
    title: "Your inventory",
    goal: "Fill the CMDB in three ways: by hand, from a spreadsheet, and from a network scan.",
    tasks: [
      {
        id: "first",
        page: "cis",
        title: "Add your first server by hand",
        need: "Required",
        after: ["users"],
        why: "Doing one by hand teaches you what a good record contains. This server will run our example, an online shop.",
        steps: [
          "Select Add CI.",
          "Choose Physical Server as the type.",
          "Fill in the fields below, including the owner.",
          "Select Create CI.",
        ],
        example: [
          ["Name", "shop-srv-01"],
          ["IP address", "10.20.1.11"],
          ["Owner", "Lina Torres"],
          ["Location", "Main server room"],
          ["Serial number", "SN-1001"],
          ["Model", "Any in the list"],
          ["CPU cores and RAM", "16 and 64"],
        ],
        result:
          "The server has an ID, a completeness score and its first line of history. Every other page can now refer to it.",
        check: (db) => db.cis.some((c) => c.source === "Manual" && c.typeId !== "service"),
      },
      {
        id: "import",
        page: "importExport",
        title: "Import the rest from a spreadsheet",
        need: "Required",
        after: ["users"],
        practiceFile: true,
        why: "Most teams already have a list in Excel. Importing it is much faster than typing.",
        steps: [
          "Select Download practice file below. It lists five items for the shop.",
          "Drop the file on the page.",
          "Check that the columns match, then select Check the data.",
          "Select Import 5 CIs.",
        ],
        result:
          "You now have an application, a database, a virtual machine, a firewall and a switch. Their technical fields are still empty, which is normal after an import.",
        check: (db) => db.cis.filter((c) => c.source === "Import").length >= 3,
      },
      {
        id: "credential",
        page: "security",
        title: "Store a scan account",
        need: "Recommended",
        after: [],
        why: "A network scan has to sign in to devices. The account is kept here, so nobody types it into a scan.",
        steps: [
          "Select Add credential.",
          "Enter a name and choose SSH key.",
          "Select Add credential. A made-up secret is created for you.",
        ],
        example: [
          ["Name", "linux-login"],
          ["Kind", "SSH key"],
          ["Username", "svc-cmdb"],
        ],
        result:
          "The New scan form can now use this account. Never enter a real password in this demo.",
        check: (db) => db.credentials.length > 0,
      },
      {
        id: "scan",
        page: "discovery",
        title: "Run your first scan",
        need: "Recommended",
        after: ["credential"],
        why: "A scan finds equipment that nobody wrote down. It is simulated here, so nothing on your network is contacted.",
        steps: [
          "Select New scan and give it a name.",
          "Keep SSH, set the IP range below, then select Create scan.",
          "Select Run now and wait for it to finish.",
        ],
        example: [
          ["Name", "Head office servers"],
          ["IP range", "10.20.1.0/24"],
        ],
        result:
          "The scan compared what it found with your records. Anything marked New is missing from the CMDB.",
        check: (db) => db.scans.some((s) => s.runs.length > 0),
      },
      {
        id: "found",
        page: "discovery",
        title: "Add a device the scan found",
        need: "Recommended",
        after: ["scan"],
        why: "A scan only reports. You decide what belongs in the CMDB, using the scope you agreed earlier.",
        steps: ["Find a device marked New in the results.", "Select Add to CMDB."],
        result:
          "The device is recorded, but it has no owner or location. You will give it an owner in the next required task.",
        check: (db) => db.cis.some((c) => c.source === "Discovery"),
      },
      {
        id: "precedence",
        page: "reconciliation",
        title: "Decide which source to trust",
        need: "Optional",
        after: ["import"],
        why: "When two sources disagree about a CI, the one higher in this list wins by default. The order here is sensible, so change it only if you have a reason.",
        steps: [
          "Look at the Source precedence list.",
          "Use the arrows to move Import above Azure, or skip this task.",
        ],
        result: "The order is used whenever you resolve a conflict between two sources.",
        check: (db) => db.precedence.map((p) => p.source).join() !== DEFAULT_ORDER,
      },
      {
        id: "owners",
        page: "dataQuality",
        href: "/data-quality?issue=owner",
        title: "Give every CI an owner",
        need: "Required",
        after: ["first", "import"],
        why: "A record without an owner goes out of date because nobody feels responsible for it.",
        steps: [
          "Select No owner to see what is missing.",
          "Choose Assign owner on each row until the list is empty.",
        ],
        result: "Ownership is now 100%. Governance Center measures this, and so will your auditor.",
        check: (db) => live(db).length >= 4 && live(db).every((c) => c.ownerId),
      },
    ],
  },
  {
    title: "Connections",
    goal: "This turns a plain list into a map. Impact analysis only works once the links exist.",
    tasks: [
      {
        id: "links",
        page: "relationships",
        title: "Link the equipment together",
        need: "Required",
        after: ["first", "import"],
        why: "The system cannot guess that the shop needs its database. You tell it here.",
        steps: [
          "In the picker, choose shop-srv-01 as the centre.",
          "Select Add relationship and add the first link below.",
          "Choose shop-web as the centre and add the other two.",
          "Connected the wrong CI? Select the line, then Disconnect.",
        ],
        example: [
          ["Link 1", "shop-srv-01, Connects to, shop-sw-01"],
          ["Link 2", "shop-web, Runs on, shop-srv-01"],
          ["Link 3", "shop-web, Uses, shop-db-01"],
        ],
        result:
          "The map shows three links. Read them from top to bottom: each CI needs the ones below it.",
        check: (db) =>
          db.relationships.filter(
            (r) => db.cis.find((c) => c.id === r.sourceId)?.typeId !== "service",
          ).length >= 3,
      },
      {
        id: "service",
        page: "services",
        title: "Create your first business service",
        need: "Required",
        after: ["links"],
        why: "Managers and customers think in services, not servers. This gives the equipment a purpose.",
        steps: [
          "Select New service.",
          "Enter the details below.",
          "Under Supporting CIs, choose shop-web only. The rest follows from the links.",
          "Select Save service.",
        ],
        example: [
          ["Name", "Online Shop"],
          ["Criticality", "Critical"],
          ["SLA", "99.9"],
          ["Supporting CIs", "shop-web"],
        ],
        result:
          "The service is linked to shop-web, and through it to the server, the database and the switch.",
        check: (db) => db.services.some((s) => s.supportingCiIds.length > 0),
      },
      {
        id: "see-map",
        page: "serviceMap",
        title: "See the whole chain",
        need: "Recommended",
        after: ["service"],
        why: "This is the picture you have been building. Check that nothing is missing.",
        steps: [
          "Read from the service at the top to the network at the bottom.",
          "Check that shop-web, shop-srv-01, shop-db-01 and shop-sw-01 are all there.",
          "Tick this task when you have looked.",
        ],
        result: "If any box in this chain fails, you can now see that the Online Shop is at risk.",
      },
      {
        id: "monitoring",
        page: "integrations",
        title: "Connect your monitoring tool",
        need: "Recommended",
        after: ["first"],
        why: "Monitoring tells the CMDB whether each CI is healthy. Without it, you only know what you own, not how it is doing.",
        steps: [
          "Find Zabbix under Monitoring.",
          "Select Connect, then confirm.",
          "Select Sync now to refresh the health badges.",
        ],
        result:
          "Health badges on CIs and services now follow the monitoring tool. Here the results are random, so a CI may turn amber or red.",
        check: (db) => db.integrations.some((i) => i.group === "Monitoring" && i.connected),
      },
    ],
  },
  {
    title: "Protection",
    goal: "Save the approved state before daily changes begin.",
    tasks: [
      {
        id: "license",
        page: "licenses",
        title: "Record a license or contract",
        need: "Recommended",
        after: ["first"],
        why: "An expired support contract is usually discovered on the day you need it. Recording the date prevents that.",
        steps: [
          "Select Add license.",
          "Enter the details below, with an expiry date about two months from now.",
          "Select Save.",
        ],
        example: [
          ["Name", "Server support"],
          ["Vendor", "Dell"],
          ["Kind", "Contract"],
          ["Units owned and used", "5 and 1"],
        ],
        result: "It now counts towards the 30, 60 and 90 day warnings here and on the Dashboard.",
        check: (db) => db.licenses.length > 0,
      },
      {
        id: "baseline",
        page: "baselines",
        title: "Capture an approved baseline",
        need: "Recommended",
        after: ["first"],
        why: "You can only notice an unwanted change if you saved what was correct.",
        steps: ["Select Capture baseline.", "Choose shop-srv-01.", "Select Capture."],
        result:
          "The server's current settings are saved as approved. If they change, this page marks the row as Differs.",
        check: (db) => db.baselines.length > 0,
      },
      {
        id: "backup",
        page: "backup",
        title: "Back up, then test the backup",
        need: "Required",
        after: ["import"],
        why: "You have done real work now. A backup that was never tested may not work when you need it.",
        steps: [
          "Select Back up now and wait for it to finish.",
          "On the new row, select Test restore.",
        ],
        result:
          "Restore test says Passed, so you know this backup can be used. The backup is simulated in this demo.",
        check: (db) => db.backups.some((b) => b.restoreTest === "Passed"),
      },
    ],
  },
  {
    title: "Daily work",
    goal: "The setup is complete. Now use it the way your team will every day.",
    tasks: [
      {
        id: "incident",
        page: "incidents",
        title: "Handle an incident",
        need: "Required",
        after: ["users", "import"],
        why: "Something breaks. Linking the ticket to a CI shows everyone what is affected.",
        steps: [
          "Select New incident.",
          "Enter the title below, link shop-db-01 and create it.",
          "Open the ticket and add a note about what you found.",
          "Set the status to Resolved.",
        ],
        example: [
          ["Title", "Online shop is slow"],
          ["Affected CI", "shop-db-01"],
          ["Priority", "High"],
        ],
        result:
          "The ticket is also on the Tickets tab of shop-db-01, so the next person can see its history.",
        check: (db) => db.incidents.some((i) => i.resolvedAt),
      },
      {
        id: "change",
        page: "changes",
        title: "Make a safe change",
        need: "Required",
        after: ["service"],
        why: "You want to upgrade the database to fix the slowness. First find out what that could break.",
        steps: [
          "Select New change and enter the title below.",
          "Choose shop-db-01, set the start and end to today, then select Analyse impact.",
          "Notice that the Online Shop is listed as at risk. Select Submit for approval.",
          "Open the change, select Approve, then Mark as implemented.",
        ],
        example: [
          ["Title", "Upgrade shop-db-01"],
          ["Type", "Normal"],
        ],
        result:
          "The system found the Online Shop by following the links you made: database, application, service. This is the main reason a CMDB exists.",
        check: (db) => db.changes.some((c) => c.state === "Implemented"),
      },
      {
        id: "update",
        page: "cis",
        href: "/cis?q=shop-db-01",
        title: "Update the record after the change",
        need: "Required",
        after: ["change"],
        why: "The upgrade is done, but the CMDB still shows the old details. If people skip this step, the data slowly becomes wrong.",
        steps: [
          "Open shop-db-01.",
          "Select Edit.",
          "Fill in the fields below. They were empty after the import.",
          "Select Save changes.",
        ],
        example: [
          ["Engine", "PostgreSQL"],
          ["Version", "16.2"],
          ["Port", "5432"],
        ],
        result:
          "The History tab shows the old and new values with your name. Governance Center counts the change as updated in time.",
        check: (db) => {
          const ids = new Set(
            db.changes.filter((c) => c.state === "Implemented").flatMap((c) => c.ciIds),
          );
          return db.audit.some(
            (a) =>
              a.action === "update" &&
              a.subject === "ci" &&
              ids.has(a.subjectId) &&
              db.changes.some((c) => c.ciIds.includes(a.subjectId) && c.createdAt < a.timestamp),
          );
        },
      },
      {
        id: "problem",
        page: "problems",
        title: "Find a repeating fault",
        need: "Optional",
        after: ["incident"],
        why: "Two incidents on the same CI suggest one underlying cause.",
        steps: [
          "Report a second incident on shop-db-01 from the Incidents page.",
          "Come back here. shop-db-01 is now under Recurring issues.",
          "Select Raise problem and write down a root cause.",
        ],
        result:
          "Both incidents are linked to one problem, so the cause is fixed once instead of twice.",
        check: (db) => db.problems.length > 0,
      },
    ],
  },
  {
    title: "Checks and reporting",
    goal: "Prove that the system is working and keep it that way.",
    tasks: [
      {
        id: "audit",
        page: "audit",
        title: "Read your own history",
        need: "Recommended",
        after: ["first"],
        why: "Everything you did to a CI was recorded while you worked.",
        steps: [
          "Look through the list from bottom to top.",
          "Find the moment you added the first server and the moment you linked it.",
          "Tick this task when you have looked.",
        ],
        result:
          "Nobody can edit this list, so you can rely on it in an audit or when something goes wrong.",
      },
      {
        id: "roles",
        page: "cis",
        title: "See the system as a CI Owner",
        need: "Recommended",
        after: ["users", "owners"],
        why: "Seeing it through another role is the quickest way to understand permissions.",
        steps: [
          "Open the user menu at the top right and choose CI Owner.",
          "Open a CI that this person owns. Edit is there.",
          "Open one they do not own. Edit is gone.",
          "Switch back to Admin, then tick this task.",
        ],
        result:
          "People can look after their own records without being able to damage anyone else's.",
      },
      {
        id: "report",
        page: "reports",
        title: "Produce your first report",
        need: "Recommended",
        after: ["owners"],
        why: "Managers and auditors will ask for a list. It takes one click.",
        steps: [
          "Open Asset inventory and check the rows.",
          "Select CSV to download it.",
          "Tick this task.",
        ],
        result:
          "The report is made from live data, so it is always as good as the records behind it.",
      },
      {
        id: "goal",
        page: "governance",
        href: "/governance?tab=objectives",
        title: "Set one goal",
        need: "Recommended",
        after: ["owners"],
        why: "Setup is a one-time job. Keeping the data correct is not, so give the team something to aim for.",
        steps: ["Type a goal in New objective.", "Select Add."],
        example: [["Goal", "Add all production servers by the end of the quarter"]],
        result: "It is due in 90 days. Review this page with your team once a month.",
        check: (db) => db.objectives.length > 0,
      },
    ],
  },
];
export const TASKS: SetupTask[] = PHASES.flatMap((p) => p.tasks);
export const TASK_MAP: Record<string, SetupTask> = Object.fromEntries(TASKS.map((t) => [t.id, t]));

/**
 * Five shop items, using the types and people that exist right now so the import has no errors.
 * A name the formula guard would change falls back to what the import also accepts: the type id or
 * the person's email.
 */
export function practiceCsv(db: Database): string {
  const people = db.users.filter((u) => u.active).map((u) => personRef(u));
  const type = (id: string) => {
    const name = db.ciTypes.find((t) => t.id === id)?.name;
    return name && !isFormulaLike(name) ? name : id;
  };
  const rows: [string, string, string][] = [
    ["shop-web", "application", "10.20.1.21"],
    ["shop-db-01", "database", "10.20.1.31"],
    ["shop-vm-01", "vm", "10.20.1.41"],
    ["shop-fw-01", "firewall", "10.20.1.1"],
    ["shop-sw-01", "network", "10.20.1.2"],
  ];
  return toCsv(
    rows.map(([name, t, ip], i) => ({
      Name: name,
      Type: type(t),
      Status: "Active",
      Environment: "Prod",
      Owner: people[i % people.length],
      Location: "Main server room",
      "IP address": ip,
    })),
  );
}
