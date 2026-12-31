import type { PageKey } from "@/lib/nav";

/**
 * Tutorials for every module. The Guide page and the on-screen tour both read from here.
 * `find` is a CSS selector, optionally followed by "::text" to pick the first visible match containing that text.
 * `query` opens a tab or view before the step is shown.
 */
export interface GuideStep {
  title: string;
  text: string;
  find?: string;
  query?: string;
}
export interface Guide {
  key: GuideKey;
  title: string;
  icon: string;
  href: string;
  group: string;
  summary: string;
  who: string;
  terms?: [string, string][];
  steps: GuideStep[];
  practice: { goal: string; steps: string[] };
  tips: string[];
}
export type GuideKey = Exclude<PageKey, "guide" | "setup"> | "basics" | "ciDetail";

const s = (title: string, text: string, find?: string, query?: string): GuideStep => ({
  title,
  text,
  find,
  query,
});
const card = (title: string) => `main [data-slot=card]::${title}`;
const button = (label: string) => `main button::${label}`;
/** Tables become cards on a phone. */
const TABLE = "main table, main [data-cards]";
const ROW_CHECKBOX = "main table [role=checkbox], main [data-cards] [role=checkbox]";
const ROW = "main tbody tr, main [data-cards] > li";
const tab = (label: string) => `main [role=tab]::${label}`;

export const GUIDES: Guide[] = [
  {
    key: "basics",
    title: "Getting around",
    icon: "book-open",
    href: "/",
    group: "Start here",
    summary:
      "The menu, search, tenant switcher and user menu are on every page. Learn these once and the rest of the system is easy to find.",
    who: "Everyone. The menu hides pages your role cannot open.",
    terms: [
      [
        "CI",
        "Configuration item. Anything you track: a server, a database, an application, a license or a business service.",
      ],
      [
        "CMDB",
        "Configuration management database. The single list of all CIs and how they depend on each other.",
      ],
      ["Tenant", "An organisation or branch whose data is kept apart from the others."],
    ],
    steps: [
      s(
        "The menu",
        "Pages are grouped by job, from Configuration to Governance. The numbers beside Incidents and Changes show how many are still open or waiting. On a phone, open it with this button.",
        "[data-slot=sidebar-content], header [data-slot=sidebar-trigger]",
      ),
      s(
        "Search everything",
        "Press ⌘K on a Mac or Ctrl+K on Windows. Type part of a name, ID or IP address to jump to a CI. You can also open pages and start actions from here.",
        "header button::Search",
      ),
      s(
        "Tenant switcher",
        "Choose one tenant to see only its data, or All tenants to see everything you may see. The menu lists only the tenants you work in, and you can change data only in those. The choice applies to every page. On a phone, open the menu and select your name.",
        "header button::Tenant",
      ),
      s(
        "Notifications",
        "A red dot means something is unread. Select a message to open the record it is about.",
        "header button::Notifications",
      ),
      s(
        "Light and dark",
        "Switch the theme here. More display options are in Settings.",
        "header button::theme",
      ),
      s(
        "Add a CI from anywhere",
        "This button opens the new CI form on top of the page you are on, so you do not lose your place.",
        "header button::Add CI",
      ),
      s(
        "Your account and role",
        "Open this menu to switch role. On a phone, your name is at the bottom of the menu. Each role sees different pages and buttons, which is the quickest way to learn how permissions work.",
        "header button::Open user menu",
      ),
    ],
    practice: {
      goal: "Find a server without using the menu.",
      steps: [
        "Press ⌘K or Ctrl+K.",
        "Type srv-00.",
        "Choose one of the servers under Configuration items.",
        "Check that its record opens.",
      ],
    },
    tips: [
      "Filters and tabs are kept in the page address. Copy the address to return to exactly the same view.",
      "The Simulation mode badge is a reminder that nothing here touches a real system.",
    ],
  },
  {
    key: "dashboard",
    title: "Dashboard",
    icon: "layout-dashboard",
    href: "/",
    group: "Overview",
    summary:
      "A one-page summary of your whole estate: how many CIs you have, what is broken, what is waiting for approval and how good your data is.",
    who: "Everyone.",
    terms: [
      [
        "Data quality score",
        "0 to 100. The average completeness of your CIs, with a penalty for records not seen for over 30 days.",
      ],
      ["Estate", "All the CIs you manage, taken together."],
    ],
    steps: [
      s(
        "Pick an environment",
        "Prod is live, UAT is for testing and Dev is for building. Choose one and the CI figures below follow.",
        button("All environments"),
      ),
      s(
        "Filter by CI type",
        "Tick one or more types, such as Physical Server, to focus the dashboard. A Reset button appears while a filter is on.",
        button("Filter"),
      ),
      s(
        "Business services",
        "The banner rotates through your main services. Use the arrows or dots to move between them.",
        "main section::uptime",
      ),
      s(
        "Key numbers",
        "Each card shows one figure. Start your day with Open incidents and Pending changes, then check Expiring licenses.",
        "main a::Open incidents",
      ),
      s(
        "Incident trend",
        "The lines compare incidents opened and resolved each month. If Opened stays above Resolved, your backlog is growing.",
        card("tickets in 8 months"),
      ),
      s(
        "Recent activity",
        "The latest changes to your records, with who made them. Select a row to see the CI, or View all for the full audit trail.",
        card("Recent activity"),
      ),
      s(
        "Breakdown charts",
        "See which types you own most of, what state they are in and how old your equipment is. Anything over 5 years is worth planning to replace.",
        card("CIs by type"),
      ),
      s(
        "Quick actions",
        "Shortcuts to the tasks people do most often. You only see the ones your role allows.",
        card("Quick actions"),
      ),
    ],
    practice: {
      goal: "Find the CI that causes the most incidents.",
      steps: [
        "Scroll to Top CIs by incidents at the bottom.",
        "Select the first CI in the list.",
        "On its record, open the Tickets tab to see what went wrong.",
      ],
    },
    tips: [
      "Hover over a chart to see exact figures.",
      "Numbers update straight away when you change a record on another page.",
    ],
  },
  {
    key: "cis",
    title: "CI Explorer",
    icon: "boxes",
    href: "/cis",
    group: "Configuration",
    summary:
      "The main list of everything you track. Use it to find, add, edit, export and bulk-update CIs.",
    who: "Everyone can view. Admin and CMDB Manager can add, edit and delete any CI. CI Owner edits only their own. Helpdesk manages workstations.",
    terms: [
      ["Owner", "The person accountable for keeping the record correct."],
      ["Completeness", "The share of expected fields that are filled in."],
    ],
    steps: [
      s(
        "Search",
        "Type any part of a name, IP address, owner or attribute. The list narrows as you type.",
        "main input[aria-label='Search CIs']",
      ),
      s(
        "Filter",
        "Combine filters such as Type, Status and Owner. Each option shows how many CIs match. Choose Clear all to start again.",
        button("Type"),
      ),
      s(
        "Sort and read the list",
        "Select a column heading to sort, and again to reverse. Select a row to open the full record.",
        TABLE,
      ),
      s(
        "Choose columns",
        "Show extra columns such as Health, Warranty expiry or Last seen, and hide the ones you do not need.",
        button("Columns"),
      ),
      s(
        "Update many at once",
        "Tick the boxes on the left. A bar appears where you can change status, assign an owner or delete all the selected CIs together. After a delete, select Undo in the message within 20 seconds to bring them back.",
        ROW_CHECKBOX,
      ),
      s(
        "Save a view",
        "Set your filters, then choose Save current filters and give it a name. Next time, open it from this menu in one click. People in the tenant picked in the header see it too.",
        button("Saved views"),
      ),
      s(
        "Export",
        "Downloads a CSV of the CIs that match your current filters, ready to open in Excel.",
        button("Export"),
      ),
      s(
        "Add a CI",
        "Choose a type first, because the form changes to suit it. Fields marked with a red star are required.",
        button("Add CI"),
      ),
    ],
    practice: {
      goal: "Give an owner to a CI that has none.",
      steps: [
        "Open Saved views and choose Unowned CIs.",
        "Tick the first CI.",
        "In the bar that appears, open Assign owner and pick a person.",
        "Check that the CI leaves the list.",
      ],
    },
    tips: [
      "Deleting a CI also removes its relationships. The audit trail keeps a record of the deletion.",
      "Prefer setting status to Retired over deleting, so the history stays easy to find.",
    ],
  },
  {
    key: "ciDetail",
    title: "CI record",
    icon: "server",
    href: "/cis",
    group: "Configuration",
    summary:
      "Everything known about one CI, split into tabs: its details, what it depends on, its tickets, licenses, weaknesses and full history.",
    who: "Everyone can view. Edit and Delete appear only if your role allows them for this CI.",
    terms: [
      ["Attribute", "A field that belongs to one CI type, such as RAM for a server."],
      ["Drift", "A setting that no longer matches the approved baseline."],
    ],
    steps: [
      s(
        "Status at a glance",
        "Status says where the CI is in its life, such as Active or Retired. Health comes from monitoring and says whether it is working.",
        "main .glass::Completeness",
      ),
      s(
        "Overview",
        "Owner, environment, location, dates and tags. Needs attention lists the fields still missing, with a button to fill them in.",
        tab("Overview"),
      ),
      s(
        "Attributes",
        "The technical details for this type, such as serial number, model and memory.",
        tab("Attributes"),
        "tab=attributes",
      ),
      s(
        "Relationships",
        "Shows what this CI relies on and what relies on it. Add or remove links here.",
        tab("Relationships"),
        "tab=relationships",
      ),
      s(
        "Tickets",
        "Incidents, changes and problems linked to this CI. Check here first when something breaks.",
        tab("Tickets"),
        "tab=tickets",
      ),
      s(
        "History",
        "Every edit, with the old value, new value, person and time. Nothing here can be changed.",
        tab("History"),
        "tab=history",
      ),
      s(
        "Edit the record",
        "Opens the same form used to create a CI. Each field you change becomes its own line in History.",
        button("Edit"),
      ),
      s(
        "See it on the map",
        "Opens the Relationship Map with this CI in the centre.",
        "main a::Open in map",
      ),
    ],
    practice: {
      goal: "Change a location and confirm it was recorded.",
      steps: [
        "Open any CI from CI Explorer.",
        "Select Edit, change Location, then Save changes.",
        "Open the History tab.",
        "Find your change at the top, with the old and new value.",
      ],
    },
    tips: [
      "The QR label tab shows a code you can print and stick on the equipment.",
      "The Drift and Vulnerabilities tabs warn you about risks on this CI only.",
    ],
  },
  {
    key: "relationships",
    title: "Relationship Map",
    icon: "waypoints",
    href: "/relationships",
    group: "Configuration",
    summary:
      "A picture of how CIs depend on each other. Use it to answer the question: if this breaks, what else stops working?",
    who: "Everyone can view. Adding and removing links needs edit permission on the CI.",
    terms: [
      ["Root", "The CI at the centre of the map."],
      ["Hop", "One step along a link. Two hops means the neighbours of its neighbours."],
      ["Relies on", "Arrows point from a CI to the one it needs."],
    ],
    steps: [
      s(
        "Choose the centre",
        "Pick the CI you want to study by name, ID or IP address.",
        "main .glass button",
      ),
      s(
        "Set the depth",
        "Start with 1 or 2 hops. Three hops shows more but is harder to read. The map shows the 80 nearest CIs at most.",
        "main [aria-label=Depth]",
      ),
      s(
        "Filter link types",
        "Switch a type off to hide those links. For example, leave only Runs on to see which machines host an application.",
        "main [aria-label='Relationship types']",
      ),
      s(
        "Read the map",
        "CIs above the root rely on it, so they are affected if it fails. CIs below are what the root itself needs. The coloured edge shows status.",
        "main .react-flow",
      ),
      s(
        "Open a CI",
        "Select a box to see its details and links. Use as root moves it to the centre, and Open CI goes to its record. Drag the background to move around.",
        "main .react-flow__node",
      ),
      s(
        "Add or remove a link",
        "Use this button, or drag from the dot under one box to the dot above another. Connected the wrong CI? Select the line, then Disconnect. You can also open a box and select Disconnect beside a link. Neither CI is deleted.",
        button("Add relationship"),
      ),
      s(
        "Tidy up",
        "If you have moved boxes around, Auto-layout puts them back in neat rows.",
        button("Auto-layout"),
      ),
    ],
    practice: {
      goal: "Find out which services a database supports.",
      steps: [
        "In the picker, search for db and choose a database.",
        "Set the depth to 3 hops.",
        "Look at the top rows for boxes labelled Business Service.",
        "Those services are at risk if the database fails.",
      ],
    },
    tips: [
      "The small map in the corner helps you move around a large picture.",
      "On a phone, pinch to zoom or use the + button.",
    ],
  },
  {
    key: "ciTypes",
    title: "CI Types & Attributes",
    icon: "shapes",
    href: "/ci-types",
    group: "Configuration",
    summary:
      "Decide what kinds of things you track and which fields each one has. Changes apply to the CI form at once, with no coding.",
    who: "Admin and CMDB Manager can edit. Everyone else can view.",
    terms: [
      ["CI type", "A category such as Physical Server or Database, with its own fields."],
      ["Required attribute", "A field that must be filled in before a CI can be saved."],
    ],
    steps: [
      s(
        "Choose a type",
        "The number shows how many CIs use each type.",
        "main nav[aria-label='CI types']",
      ),
      s(
        "Name and category",
        "Keep names short and clear. The category groups similar types, such as Hardware or Software.",
        "main input",
      ),
      s(
        "Pick an icon",
        "The icon appears beside every CI of this type, in lists and on maps.",
        "main [role=radiogroup]",
      ),
      s(
        "Edit attributes",
        "Each row is one field on the form. Choose what it holds: text, number, date, a list to select from, yes or no, or an IP address.",
        "main input[aria-label='Attribute label']",
      ),
      s(
        "Make a field required",
        "Turn on Required for information you cannot do without. Too many required fields makes adding CIs slow.",
        "main label::Required",
      ),
      s(
        "Add an attribute",
        "Adds an empty row at the bottom. Drag the handle or use the arrows to change the order.",
        button("Add attribute"),
      ),
      s(
        "Save",
        "Nothing changes until you save. Completeness scores are then worked out again for every CI of this type.",
        button("Save type"),
      ),
      s(
        "Create a new type",
        "Start from scratch for something you do not track yet, such as printers or cameras.",
        button("New CI type"),
      ),
    ],
    practice: {
      goal: "Start tracking printers.",
      steps: [
        "Select New CI type and name it Printer.",
        "Choose the printer icon.",
        "Add an attribute called Model and set it as Required.",
        "Select Save type.",
        "Select Add CI at the top and check that Printer is in the type list.",
      ],
    },
    tips: [
      "You cannot delete a type while CIs still use it.",
      "A new attribute lowers the completeness of existing CIs until someone fills it in.",
    ],
  },
  {
    key: "audit",
    title: "Audit Trail",
    icon: "history",
    href: "/audit",
    group: "Configuration",
    summary:
      "A permanent record of every change to your CIs and to the records and settings around them, such as tickets, workflows, users and roles: who changed what, when, and the value before and after. Secrets are never shown, only that they changed. You see changes in your own tenants, and changes to admin settings such as integrations, credentials, users and roles only if your role can open those settings.",
    who: "Everyone can view. Nobody can edit it.",
    terms: [["Audit event", "One recorded action. Saving three fields creates three events."]],
    steps: [
      s(
        "Search",
        "Look for a CI or other item by name, a field such as location, or an old or new value.",
        "main input[aria-label='Search audit trail']",
      ),
      s(
        "Filter by action",
        "Choose Create, Update, Delete or Relate. Relate means a link between two CIs was added or removed.",
        button("Action"),
      ),
      s(
        "Filter by kind",
        "Show only CIs, or only one kind of record, such as incidents, workflows or users.",
        button("Kind"),
      ),
      s("Filter by person", "See everything one person has changed.", button("User")),
      s("Limit the period", "Show the last 1, 7 or 30 days.", button("Last days")),
      s(
        "Read the changes",
        "Red is the old value and green is the new one. Select a row to compare them side by side.",
        TABLE,
      ),
      s(
        "Switch to timeline",
        "Timeline groups events by day, which is easier when you are working out what happened in order.",
        "main [aria-label=View]",
      ),
      s(
        "Export for auditors",
        "Downloads the events you have filtered as a CSV file.",
        button("Export"),
      ),
    ],
    practice: {
      goal: "See what was deleted this month.",
      steps: [
        "Open Action and tick Delete.",
        "Open Last days and choose 30.",
        "If the list is empty, nothing was deleted. Delete a test CI and look again.",
      ],
    },
    tips: ["When a service breaks, filter to the last day. A recent change is often the cause."],
  },
  {
    key: "importExport",
    title: "Import / Export",
    icon: "arrow-left-right",
    href: "/import-export",
    group: "Discovery",
    summary:
      "Load many CIs from a spreadsheet in four guided steps, or download your inventory as a CSV file.",
    who: "Everyone can export. Importing needs permission to create CIs: Admin, CMDB Manager, or Helpdesk for workstations.",
    terms: [
      ["Mapping", "Matching a column in your file to a field in the CMDB."],
      ["CSV", "A simple spreadsheet format that Excel can open and save."],
    ],
    steps: [
      s(
        "See a correct file first",
        "Download the sample and open it in Excel. Copy its layout for your own data.",
        button("Download the sample"),
      ),
      s(
        "Upload",
        "Drop a CSV or Excel file here. It is read in your browser and is never uploaded. Up to 2,000 rows are used.",
        button("Drop a CSV"),
      ),
      s(
        "Or practise safely",
        "Try sample data loads a small example that contains deliberate mistakes, so you can see how errors look.",
        button("Try sample data"),
      ),
      s(
        "The four steps",
        "Upload, map your columns, preview the result, then import. Name and Type must be mapped. Rows with errors are shown in red and skipped, so good rows still go in.",
        "main [data-slot=card-header]",
      ),
      s(
        "Export",
        "Filter by type, status or environment, check the count, then select Download CSV.",
        tab("Export"),
        "tab=export",
      ),
    ],
    practice: {
      goal: "Import the sample file and understand its errors.",
      steps: [
        "Select Try sample data.",
        "Check the column matches, then select Check the data.",
        "Find the three rows with errors: an invalid IP address, a missing name and an unknown type.",
        "Select Import 3 CIs to load the correct rows.",
      ],
    },
    tips: [
      "Type names must match a name in CI Types & Attributes.",
      "Imported CIs have no type attributes yet. Complete them from Data Quality.",
    ],
  },
  {
    key: "discovery",
    title: "Discovery Scans",
    icon: "radar",
    href: "/discovery",
    group: "Discovery",
    summary:
      "Finds devices on a network range and compares them with the CMDB, so you can spot equipment nobody recorded. Scans here are simulated.",
    who: "Admin and CMDB Manager.",
    terms: [
      ["IP range", "The addresses to scan, in CIDR form. 10.10.0.0/24 covers 256 addresses."],
      [
        "Protocol",
        "How the scan talks to devices. SNMP suits network equipment, WMI suits Windows, SSH suits Linux, and Agent suits staff computers.",
      ],
      ["Credential", "The account the scan signs in with, kept in Security & Credentials."],
    ],
    steps: [
      s(
        "Choose a scan",
        "Each card shows the protocol, the range, the schedule and the last result.",
        "main ul button",
      ),
      s(
        "Run it",
        "Devices appear one by one while the scan runs. You can stop at any time, but the results are then discarded.",
        button("Run now"),
      ),
      s(
        "Read the results",
        "New means the device is not in the CMDB. Updated means something changed. Unchanged means the record already matches. Select Add to CMDB on a new device to record it.",
        "main [data-slot=card]",
      ),
      s(
        "Turn the schedule on or off",
        "Switch it off to pause a scan without deleting it.",
        "main label::Scheduled",
      ),
      s(
        "Check the history",
        "Compare runs over time. A sudden fall in devices found can mean a network or password problem.",
        "main section::Scan history",
      ),
      s(
        "Create a scan",
        "Give it a name, protocol, IP range and credential, then choose Daily, Weekly, Manual or a custom Cron time.",
        button("New scan"),
      ),
    ],
    practice: {
      goal: "Find an unrecorded device and add it.",
      steps: [
        "Choose DC1 server sweep and select Run now.",
        "Wait for the scan to finish.",
        "Find a device marked New and select Add to CMDB.",
        "Open its record and fill in the owner and location.",
      ],
    },
    tips: [
      "Devices added from a scan have no owner. Assign one straight away.",
      "Start with a small range so the results are easy to check.",
    ],
  },
  {
    key: "reconciliation",
    title: "Reconciliation",
    icon: "git-merge",
    href: "/reconciliation",
    group: "Discovery",
    summary:
      "When two sources describe the same CI differently, this page shows both versions so you can choose which values to keep.",
    who: "Admin and CMDB Manager.",
    terms: [
      ["Conflict", "Two sources that disagree about the same CI."],
      ["Match percentage", "How sure the system is that both records are the same device."],
      ["Source precedence", "The order of trust between sources."],
    ],
    steps: [
      s(
        "Pick a conflict",
        "The list shows the CI, the two sources and when the difference was found.",
        card("Conflicts"),
      ),
      s(
        "Compare side by side",
        "The left column is what the CMDB holds now. The right column is the other source. The highlighted value in each row is the one that will be kept.",
        card("match between"),
      ),
      s(
        "Choose values",
        "Select a value to keep it. Keep all picks every value from one source in a single click.",
        button("Keep all"),
      ),
      s(
        "Merge or ignore",
        "Merge writes your choices to the CI and records them in the audit trail. Ignore leaves the record as it is and closes the conflict.",
        button("Merge"),
      ),
      s(
        "Set who to trust",
        "The source nearest the top wins by default. Use the arrows to change the order, for example to trust Discovery over old imports.",
        card("Source precedence"),
      ),
    ],
    practice: {
      goal: "Merge one conflict with a mix of values.",
      steps: [
        "Open the first conflict.",
        "Select the IP address from the right and the location from the left.",
        "Select Merge.",
        "Open the CI and check its History tab.",
      ],
    },
    tips: [
      "Discovery is usually right about IP addresses. People are usually right about owners and locations.",
      "If the match percentage is low, check the equipment before you merge.",
    ],
  },
  {
    key: "labels",
    title: "Asset Labels (QR)",
    icon: "qr-code",
    href: "/labels",
    group: "Discovery",
    summary: "Print QR labels for equipment. Scanning a label opens the CI record on a phone.",
    who: "Everyone.",
    terms: [["QR label", "A square code that holds a link to one CI record."]],
    steps: [
      s(
        "Add a whole type",
        "Choose a type to add every CI of that kind to the sheet.",
        "main button[aria-label='Add all of a type'], main [role=combobox]",
      ),
      s(
        "Or pick one by one",
        "Open the picker, search and tick the CIs you want. Remove one with the × on its tag, or use Clear all.",
        button("selected"),
      ),
      s(
        "Check the preview",
        "Each label shows the code, name, ID, type and location. This is what will print.",
        "main .print-area",
      ),
      s(
        "Print",
        "Opens your browser's print window. Only the labels print, not the menus.",
        button("Print"),
      ),
      s(
        "Try scanning",
        "Opens the phone-sized scan page. The camera is simulated, so select Simulate scan to open a random server, or find a CI by name.",
        "main a::Simulate a scan",
      ),
    ],
    practice: {
      goal: "Make a label sheet for firewalls.",
      steps: [
        "Select Clear all.",
        "Open Add all of a type and choose Firewall.",
        "Check the preview.",
        "Select Print and choose Save as PDF, or cancel.",
      ],
    },
    tips: [
      "Print one label first and test it with a phone before printing a full sheet.",
      "Put the label where you can reach it without moving the equipment.",
    ],
  },
  {
    key: "incidents",
    title: "Incidents",
    icon: "siren",
    href: "/incidents",
    group: "Service Management",
    summary:
      "Record and track anything that interrupts a service, from a slow website to a failed server, until it is fixed.",
    who: "Everyone can view. Admin, CMDB Manager, CI Owner and Helpdesk can create and update.",
    terms: [
      ["Incident", "Something is broken or slow now and needs fixing."],
      ["Priority", "How urgent it is: Critical, High, Medium or Low."],
    ],
    steps: [
      s(
        "Find an incident",
        "Search by number or title.",
        "main input[aria-label='Search incidents']",
      ),
      s(
        "Filter the list",
        "Show only New tickets, or only Critical ones, to plan your work.",
        button("Priority"),
      ),
      s(
        "Read the list",
        "Select a row to open the ticket in a side panel without leaving the list.",
        TABLE,
      ),
      s(
        "Work on a ticket",
        "In the panel, change status as you go: New, In Progress, On Hold, Resolved, then Closed. Set who is responsible, and post notes in the work log so others can follow.",
        "[role=dialog]",
        "id=INC-1001",
      ),
      s(
        "Report an incident",
        "Give it a clear title and link at least one affected CI. Linking the right CI is what makes impact and trend reports useful.",
        button("New incident"),
        "",
      ),
    ],
    practice: {
      goal: "Report a problem and resolve it.",
      steps: [
        "Select New incident and enter the title Website is slow.",
        "Link a CI, such as portal-web, and create the incident.",
        "Open it, set the status to In Progress and add a note.",
        "Set the status to Resolved.",
      ],
    },
    tips: [
      "If the same CI keeps failing, raise a problem to look for the root cause.",
      "Write titles that say what users notice, not only what you think the cause is.",
    ],
  },
  {
    key: "changes",
    title: "Changes",
    icon: "git-pull-request",
    href: "/changes",
    group: "Service Management",
    summary:
      "Plan a change, see what it could affect, and get approval before anyone touches a live system.",
    who: "Everyone can view. Admin, CMDB Manager, CI Owner and Helpdesk can request. Only Admin and CMDB Manager can approve.",
    terms: [
      [
        "Risk score",
        "0 to 100. It rises with the change type, the number of Prod CIs affected, and the services at risk. 40 or more is Medium and 70 or more is High.",
      ],
      [
        "Standard, Normal, Emergency",
        "Standard is routine and low risk. Normal needs planning. Emergency cannot wait and scores highest.",
      ],
      ["Upstream", "The CIs that rely on the one you are changing."],
    ],
    steps: [
      s(
        "See what is waiting",
        "Select a state to filter the list. Pending changes need a decision.",
        "main button[aria-pressed]::Pending",
      ),
      s(
        "Compare risk",
        "Sort by Risk to review the most dangerous changes first. Impacted CIs shows how far the effect could spread.",
        TABLE,
      ),
      s(
        "Review a change",
        "The panel shows the plan, the dates, the services at risk and every CI affected. Read this before you decide.",
        "[role=dialog]",
        "id=CHG-2001",
      ),
      s(
        "Approve or reject",
        "Approvers decide at the bottom of the panel. You must write a note to reject, so the requester knows what to fix.",
        "[role=dialog] [data-slot=sheet-footer]",
        "id=CHG-2001",
      ),
      s(
        "Request a change",
        "Enter a title, the CIs and the dates, then select Analyse impact. You see the risk score and the services affected before you submit for approval.",
        button("New change"),
        "",
      ),
    ],
    practice: {
      goal: "See how risk changes with the CI.",
      steps: [
        "Select New change and enter any title.",
        "Choose pnh-sw-01 and set the dates.",
        "Select Analyse impact and note the score.",
        "Go back, choose a workstation instead and analyse again.",
        "Compare the two scores, then close the window.",
      ],
    },
    tips: [
      "After the work is done, select Mark as implemented.",
      "Update the CI record within 48 hours. Governance Center checks for this.",
    ],
  },
  {
    key: "problems",
    title: "Problems",
    icon: "bug",
    href: "/problems",
    group: "Service Management",
    summary:
      "Find and fix the cause behind incidents that keep coming back, instead of repairing the same fault again and again.",
    who: "Everyone can view. Admin, CMDB Manager, CI Owner and Helpdesk can update.",
    terms: [
      ["Problem", "The underlying cause of one or more incidents."],
      ["Workaround", "A temporary way to keep working until the real fix."],
      ["Known Error", "The cause is understood, but the permanent fix is not in place yet."],
    ],
    steps: [
      s(
        "Spot repeating faults",
        "These CIs have two or more incidents. The larger the number, the more time a permanent fix would save.",
        card("Recurring issues"),
      ),
      s(
        "Raise or open a problem",
        "Raise problem creates a record and links all the incidents for you. If one already exists, the button opens it instead.",
        "main [data-slot=card] button",
      ),
      s(
        "Review the list",
        "Not found yet in the Root cause column means someone still needs to investigate.",
        TABLE,
      ),
      s(
        "Investigate",
        "Set the status, then write down the root cause and the workaround. Select Save analysis when you are done. Linked incidents are listed below.",
        "[role=dialog]",
        "id=PRB-301",
      ),
    ],
    practice: {
      goal: "Document a root cause.",
      steps: [
        "Open any problem marked Not found yet.",
        "Set the status to Investigating.",
        "Write a root cause and a workaround.",
        "Select Save analysis, then set the status to Known Error.",
      ],
    },
    tips: [
      "An incident is about getting back to work quickly. A problem is about making sure it does not happen again.",
      "When you know the fix, request a change to put it in place.",
    ],
  },
  {
    key: "services",
    title: "Service Catalog",
    icon: "briefcase",
    href: "/services",
    group: "Service Management",
    summary:
      "The list of services your organisation depends on, and the equipment behind each one.",
    who: "Everyone can view. Admin and CMDB Manager can create. CI Owner can also edit.",
    terms: [
      ["SLA", "Service level agreement. The uptime you have promised, such as 99.9%."],
      [
        "Criticality",
        "How serious it is if the service stops. It raises the risk score of related changes.",
      ],
    ],
    steps: [
      s(
        "Read a service card",
        "The badge shows the worst health among its supporting CIs, so one failed server marks the service as Critical.",
        "main article",
      ),
      s(
        "Check the uptime",
        "The bar compares real uptime with the promise and says met or missed.",
        "main article [aria-label=Uptime]",
      ),
      s(
        "Edit a service",
        "Change the owner, SLA, criticality or supporting CIs.",
        "main button[aria-label^='Edit ']",
      ),
      s(
        "Open its map",
        "Shows every layer under the service, from applications down to the network.",
        "main article a::Open map",
      ),
      s(
        "Create a service",
        "Enter a name, the SLA and the CIs that support it. Dependency links are created for you.",
        button("New service"),
      ),
    ],
    practice: {
      goal: "Find out why a service is Critical.",
      steps: [
        "Find a service with a red Critical badge.",
        "Select Open map.",
        "Look for the box with a red edge.",
        "Select it to open the CI that needs attention.",
      ],
    },
    tips: [
      "Name services the way users do, such as Payment Gateway, not by server name.",
      "Link the applications directly. The rest of the chain follows from their own relationships.",
    ],
  },
  {
    key: "serviceMap",
    title: "Service Map",
    icon: "workflow",
    href: "/service-map",
    group: "Service Management",
    summary:
      "One service drawn in layers, from the service at the top to the network at the bottom, coloured by health.",
    who: "Everyone.",
    terms: [
      ["Layer", "One level of the picture: service, application, server, database or network."],
    ],
    steps: [
      s("Choose a service", "The map redraws for the service you pick.", "main [role=combobox]"),
      s(
        "Check each layer",
        "The summary counts the CIs in each layer and shows its worst health. Start with any layer marked Critical.",
        "main .glass::Network",
      ),
      s(
        "Follow the picture",
        "Read from top to bottom. Red and amber edges show where the trouble is, and the lines show what it affects above.",
        "main .react-flow",
      ),
      s(
        "Zoom and move",
        "Use the + and − buttons or scroll to zoom. The square button fits everything on screen again.",
        "main .react-flow__controls",
      ),
      s("Open a CI", "Select any box to go to its full record.", "main .react-flow__node"),
    ],
    practice: {
      goal: "Trace a fault to the layer it starts in.",
      steps: [
        "Choose a service with a Critical layer.",
        "Zoom in until you can read the names.",
        "Find the red box in the lowest affected layer.",
        "Open it and check its Tickets tab.",
      ],
    },
    tips: [
      "Use this map for one whole service. Use the Relationship Map to study a single CI.",
      "Grey means the CI is not monitored, not that it is healthy.",
    ],
  },
  {
    key: "lifecycle",
    title: "Lifecycle",
    icon: "refresh-cw",
    href: "/lifecycle",
    group: "Lifecycle & Reports",
    summary:
      "A board that follows equipment from the day it is ordered to the day it is disposed of.",
    who: "Everyone can view. Moving a card needs edit permission on that CI.",
    terms: [["Stage", "Ordered, In Stock, Deployed, Maintenance, Retired or Disposed."]],
    steps: [
      s(
        "Choose a type",
        "The board shows one type at a time, starting with physical servers. Choose All CI types to see everything.",
        "main [role=combobox]",
      ),
      s(
        "Read a column",
        "Each column is a stage, with the number of CIs at the top.",
        "main section[aria-label=Deployed]",
      ),
      s(
        "Read a card",
        "Shows the purchase date and warranty. Amber text means the warranty has expired.",
        "main section[aria-label=Deployed] article",
      ),
      s(
        "Move a card",
        "Drag it to another column, or use the menu on the card. The menu also works with a keyboard or on a phone.",
        "main section[aria-label=Deployed] article [role=combobox]",
      ),
      s(
        "Status follows the stage",
        "The CI status changes to match. Maintenance sets In Maintenance, and Retired or Disposed sets Retired.",
        "main section[aria-label=Maintenance]",
      ),
    ],
    practice: {
      goal: "Send a server for repair and bring it back.",
      steps: [
        "Drag any card from Deployed to Maintenance.",
        "Open the CI and check that its status is In Maintenance.",
        "Return to the board and move it back to Deployed.",
      ],
    },
    tips: [
      "Check the Relationship Map before you retire anything, to be sure nothing relies on it.",
      "Sort CI Explorer by Warranty expiry to plan replacements.",
    ],
  },
  {
    key: "licenses",
    title: "Licenses & Contracts",
    icon: "key-round",
    href: "/licenses",
    group: "Lifecycle & Reports",
    summary:
      "Track how many seats you own and use, what each agreement costs, and when it must be renewed.",
    who: "Admin, CMDB Manager and CI Owner can edit. Other roles can view the list.",
    terms: [
      ["Seat", "One person or device allowed to use the software."],
      ["Over limit", "You are using more seats than you bought, which is a compliance risk."],
    ],
    steps: [
      s(
        "Check the summary",
        "See what expires in 30, 60 and 90 days, what is over its limit, and the total yearly cost.",
        "main .grid",
      ),
      s("Filter by kind", "Show only software licenses or only support contracts.", button("Kind")),
      s(
        "Filter by expiry",
        "Find agreements that have already expired, or will within 30, 60 or 90 days.",
        button("Expiry"),
      ),
      s(
        "Read the list",
        "The usage bar turns amber above 90% and red when you are over the limit. The soonest expiry is listed first.",
        TABLE,
      ),
      s(
        "Edit or renew",
        "Select a row to change it. To renew, set the new expiry date and save. If your role only manages its own CIs, you can change only agreements that cover CIs you own.",
        ROW,
      ),
      s(
        "Add an agreement",
        "Enter the vendor, seats, cost and expiry, and link the CIs it covers.",
        button("Add license"),
      ),
    ],
    practice: {
      goal: "Renew something that expires soon.",
      steps: [
        "Open Expiry and choose Within 30 days.",
        "Select the first row.",
        "Set the expiry to one year later and save.",
        "Check that it leaves the list.",
      ],
    },
    tips: [
      "Very low usage can mean you are paying for seats nobody needs.",
      "Start renewals about 60 days early to leave time for approval.",
    ],
  },
  {
    key: "dataQuality",
    title: "Data Quality",
    icon: "badge-check",
    href: "/data-quality",
    group: "Lifecycle & Reports",
    summary:
      "Shows which records are incomplete or out of date, with shortcuts to fix them. Good data makes every other page more useful.",
    who: "Everyone can view. Fix buttons appear only for CIs you can edit.",
    terms: [
      ["Completeness", "Filled-in fields as a share of all expected fields."],
      ["Stale", "Not seen for more than 30 days, so it may no longer be true."],
    ],
    steps: [
      s(
        "Check the score",
        "The target is 90. Incomplete and stale records pull it down.",
        "main .grid",
      ),
      s(
        "See what is missing most",
        "Work on the longest bar first. One missing field repeated on many CIs is a quick win.",
        card("Most often missing"),
      ),
      s(
        "Find the weakest types",
        "Types with the lowest score are at the top.",
        card("Score by type"),
      ),
      s(
        "Choose an issue",
        "Show only incomplete records, stale ones, or those with no owner.",
        "main [aria-label=Issue]",
      ),
      s(
        "Fix it in the list",
        "Assign owner fills the gap at once. Verify confirms that a stale record is still correct. Edit opens the full form.",
        TABLE,
      ),
      s(
        "Verify in bulk",
        "Tick several rows, then select Mark as verified. Do this only after you have checked them.",
        ROW_CHECKBOX,
      ),
    ],
    practice: {
      goal: "Raise the score.",
      steps: [
        "Note the current score.",
        "Select No owner and assign an owner to three CIs.",
        "Select Stale and verify three records.",
        "Check the score again.",
      ],
    },
    tips: [
      "Spend ten minutes a week here rather than one long clean-up a year.",
      "Retired CIs are not counted.",
    ],
  },
  {
    key: "reports",
    title: "Reports & Audit",
    icon: "file-chart-column",
    href: "/reports",
    group: "Lifecycle & Reports",
    summary: "Seven ready-made reports for managers and auditors, plus a builder for your own.",
    who: "Admin, CMDB Manager, CI Owner and Auditor.",
    steps: [
      s(
        "Choose a report",
        "Each one lists what it covers, such as Ownership gaps, Change control or License compliance.",
        "main nav[aria-label=Reports]",
      ),
      s(
        "Check the preview",
        "Shows the first 60 rows with live data. The total is under the title.",
        "main [data-slot=card]",
      ),
      s(
        "Build your own",
        "Filter by type, environment and status, then tick the columns you want.",
        "main [data-slot=card]",
        "report=custom",
      ),
      s("Export to Excel", "CSV contains every row.", button("CSV"), "report=custom"),
      s(
        "Save as PDF",
        "Opens the print window. Choose Save as PDF as the printer. PDF is limited to 500 rows.",
        button("PDF"),
        "report=custom",
      ),
    ],
    practice: {
      goal: "Make a list of Prod servers and their owners.",
      steps: [
        "Select Build your own.",
        "Set CI type to Physical Server and Environment to Prod.",
        "Tick Name, Owner, Location and Warranty.",
        "Select CSV and open the file.",
      ],
    },
    tips: [
      "Reports respect the tenant switcher. Choose All tenants for a complete report.",
      "Run Ownership gaps and Data completeness before an audit, and fix what they show.",
    ],
  },
  {
    key: "baselines",
    title: "Baselines & Drift",
    icon: "git-compare",
    href: "/baselines",
    group: "Lifecycle & Reports",
    summary: "Save the approved configuration of a CI, then see exactly what has changed since.",
    who: "Everyone can view. Admin and CMDB Manager capture baselines. Accept and Revert need edit permission on the CI.",
    terms: [
      ["Baseline", "A saved copy of the settings that were approved."],
      ["Drift", "A current value that differs from the baseline."],
    ],
    steps: [
      s(
        "Check the counts",
        "Open drift is the number of differences nobody has decided on.",
        "main .grid",
      ),
      s(
        "Choose a CI",
        "Those with open drift show how serious it is. Healthy means everything still matches.",
        "main button[aria-current]",
      ),
      s(
        "Compare",
        "Rows marked Differs show the approved value in red and the current value in green.",
        TABLE,
      ),
      s(
        "Accept the new value",
        "Use this when the change was planned. The baseline is updated to match.",
        button("Accept"),
      ),
      s(
        "Or revert",
        "Use this when the change was a mistake. The CI record goes back to the approved value.",
        button("Revert"),
      ),
      s(
        "Capture a baseline",
        "Pick a CI to save its present settings as the approved version. Do this after a successful change.",
        button("Capture baseline"),
      ),
    ],
    practice: {
      goal: "Deal with one drift.",
      steps: [
        "Choose a CI marked High.",
        "Find the row marked Differs.",
        "Select Revert and confirm.",
        "Check that the CI now shows Healthy, unless it has other differences.",
      ],
    },
    tips: [
      "Before you accept, check Changes to see if the difference was approved.",
      "Baseline your most critical servers first.",
    ],
  },
  {
    key: "vulnerabilities",
    title: "Vulnerabilities",
    icon: "shield-alert",
    href: "/vulnerabilities",
    group: "Lifecycle & Reports",
    summary:
      "Known security weaknesses matched to the software versions you run, so you know what to patch first. All entries are invented for this demo.",
    who: "Everyone can view. Admin and CMDB Manager can change the status.",
    terms: [
      ["CVE", "A public ID for one security weakness. Demo IDs start with SIM."],
      ["CVSS", "A severity score from 0 to 10. 9 and above is Critical."],
    ],
    steps: [
      s(
        "Check your exposure",
        "Exposed CIs is how many have at least one weakness that is not yet patched.",
        "main .grid",
      ),
      s(
        "Search",
        "Look up a CVE ID or a product name.",
        "main input[aria-label='Search vulnerabilities']",
      ),
      s(
        "Filter",
        "Start with Critical severity, then use Status to show only Open.",
        button("Severity"),
      ),
      s(
        "Set priorities",
        "The highest score is first. Weigh it against the number of affected CIs.",
        TABLE,
      ),
      s(
        "Act on one",
        "Open a row to see the fixed version and affected CIs. Set the status to Mitigating while you work and Patched when done. Plan a patch change starts a change request.",
        ROW,
      ),
    ],
    practice: {
      goal: "Plan a patch for the most serious weakness.",
      steps: [
        "Open the first row in the list.",
        "Read the version it is fixed in.",
        "Set the status to Mitigating.",
        "Select Plan a patch change and fill in the request.",
      ],
    },
    tips: [
      "Risk Accepted means you have decided not to fix it. Record the reason in a change or policy.",
      "A High score on an internet-facing server can matter more than a Critical one on an isolated test machine.",
    ],
  },
  {
    key: "integrations",
    title: "Integrations",
    icon: "plug",
    href: "/integrations",
    group: "Administration",
    summary:
      "Connect the CMDB to other systems: your staff directory, monitoring, cloud platforms and chat. Connections here are simulated.",
    who: "Admin only.",
    terms: [
      ["Connector", "A link to one outside system."],
      ["API key", "A secret that lets another program use the CMDB."],
      ["LDAP", "The staff directory where accounts are kept."],
    ],
    steps: [
      s(
        "Read a connector card",
        "Shows whether it is connected, its address and the last sync.",
        "main article",
      ),
      s(
        "Sync",
        "Sync now fetches the latest data. Syncing a monitoring tool also refreshes the health badges on CIs.",
        button("Sync now"),
      ),
      s(
        "Connect a system",
        "Enter the address and confirm. No password is needed in this demo.",
        "main article button::Connect",
      ),
      s(
        "Test notifications",
        "Send test checks that Email, Telegram or Teams messages would arrive.",
        button("Send test"),
      ),
      s(
        "Create an API key",
        "Give each program its own key, so you can revoke one without breaking the others. Choose read unless it must write.",
        tab("API keys"),
        "tab=keys",
      ),
      s(
        "Try the API",
        "Choose a request and select Send request to see a real example of the reply.",
        tab("API docs"),
        "tab=docs",
      ),
      s(
        "Map directory users to roles",
        "Choose the role each directory user gets when they sign in.",
        tab("Directory mapping"),
        "tab=mapping",
      ),
    ],
    practice: {
      goal: "Fetch a CI through the API.",
      steps: [
        "Open API docs.",
        "Choose GET /api/v1/cis/{id}.",
        "Enter CI-0060 and select Send request.",
        "Change the ID to one that does not exist and see the 404 reply.",
      ],
    },
    tips: [
      "Keys shown here are demo keys and open nothing.",
      "Revoke a key as soon as it is no longer needed.",
    ],
  },
  {
    key: "users",
    title: "Users & Roles",
    icon: "users",
    href: "/users",
    group: "Administration",
    summary:
      "Decide who can sign in, and what each role can view, create, edit and delete for every CI type.",
    who: "Admin only.",
    terms: [
      ["Role", "A named set of permissions. Change the role and everyone who has it is affected."],
      ["Permission matrix", "The grid of CI types against view, create, edit and delete."],
      [
        "Tenants",
        "Where a user may see and change data. All tenants is for people who work across the whole organisation. Only they can change shared settings such as roles, CI types, API keys and credentials. People see only the users they share a tenant with, and work can only be given to people of its tenant.",
      ],
    ],
    steps: [
      s(
        "Review the users",
        "Change a role or a user's tenants from the menus in each row. You cannot change your own, so you cannot lock yourself out.",
        TABLE,
      ),
      s(
        "Deactivate someone",
        "Switch Active off when a person leaves. Their history stays in the audit trail.",
        "main [role=switch]",
      ),
      s(
        "Add a user",
        "Enter a name and email, then pick a role, tenants and team. Start with the lowest role and the fewest tenants that let them do the job.",
        button("Add user"),
      ),
      s(
        "Choose a role",
        "The number shows how many people have it.",
        "main nav[aria-label=Roles]",
        "tab=roles&role=helpdesk",
      ),
      s(
        "Set permissions by type",
        "Tick what the role can do for each CI type. Changes apply at once. Taking away View also removes the others.",
        TABLE,
        "tab=roles&role=helpdesk",
      ),
      s(
        "Set other abilities",
        "Controls access to discovery, tickets, approvals, reports, administration and governance.",
        "main label::Open reports",
        "tab=roles&role=helpdesk",
      ),
      s(
        "Try a role",
        "Signs you in as someone with that role, so you can see what they see. Switch back from the user menu.",
        button("Try this role"),
        "tab=roles&role=helpdesk",
      ),
    ],
    practice: {
      goal: "Let Helpdesk edit databases, then test it.",
      steps: [
        "Open Roles and permissions and choose Helpdesk.",
        "Tick Edit on the Database row.",
        "Select Try this role.",
        "Open a database and check that Edit appears.",
        "Switch back to Admin from the user menu.",
      ],
    },
    tips: [
      "CI Owner is special: its edit permission applies only to CIs that person owns.",
      "Review roles every quarter and remove access nobody uses.",
    ],
  },
  {
    key: "workflows",
    title: "Workflows",
    icon: "route",
    href: "/workflows",
    group: "Administration",
    summary:
      "Describe what should happen after an event, such as asking for approval when a new CI is added. In this demo, workflows run only when you select Test run.",
    who: "Everyone can view. Admin and CMDB Manager can create, run and approve.",
    terms: [
      ["Trigger", "The event that starts a workflow."],
      ["Condition", "A check that must be true for it to continue."],
    ],
    steps: [
      s(
        "Read a workflow",
        "Follow the boxes from left to right: When, Only if, Notify, Approval, Then.",
        "main [data-slot=card] ol",
      ),
      s(
        "Test it",
        "Test run adds to the run count. If there is an approval step, a request appears in the inbox.",
        button("Test run"),
      ),
      s(
        "Switch it on or off",
        "Turn a workflow off while you review it, rather than deleting it.",
        "main [role=switch]",
      ),
      s(
        "Decide on approvals",
        "Requests waiting for a decision are listed here. Select Approve or Reject.",
        tab("Approvals inbox"),
        "tab=inbox",
      ),
      s(
        "Create a workflow",
        "Name it, describe the trigger, then add steps in order.",
        button("New workflow"),
        "",
      ),
    ],
    practice: {
      goal: "Run a workflow from start to finish.",
      steps: [
        "Select Test run on New CI approval.",
        "Open the Approvals inbox.",
        "Find the new request at the top.",
        "Select Approve.",
      ],
    },
    tips: [
      "Keep workflows short. Every extra approval adds waiting time.",
      "Change requests have their own approval on the Changes page.",
    ],
  },
  {
    key: "backup",
    title: "Backup & Restore",
    icon: "database-backup",
    href: "/backup",
    group: "Administration",
    summary:
      "Check that backups are running, set the schedule and prove that a backup can really be restored. Jobs here are simulated.",
    who: "Admin only.",
    terms: [
      ["Full backup", "A complete copy of everything."],
      ["Incremental backup", "Only what changed since the last backup. It is faster and smaller."],
      ["Restore test", "Loading a backup into a safe copy to prove that it works."],
    ],
    steps: [
      s(
        "Check the summary",
        "Look at when the last backup ran and how many jobs succeeded.",
        "main .grid",
      ),
      s(
        "Set the schedule",
        "A weekly full backup with daily incrementals suits most teams. Choose how long to keep them, then save.",
        card("Schedule"),
      ),
      s(
        "Back up now",
        "Run one before any risky change. The progress bar shows how far it has got.",
        button("Back up now"),
      ),
      s(
        "Review past jobs",
        "Look for Failed. Two failures in a row need attention the same day.",
        TABLE,
      ),
      s(
        "Test a restore",
        "Restores the backup to a safe copy and checks it. Nothing live is replaced.",
        button("Test restore"),
      ),
    ],
    practice: {
      goal: "Make a backup and prove it works.",
      steps: [
        "Select Back up now and wait for it to finish.",
        "Find the new job at the top of the list.",
        "Select Test restore.",
        "Check that the result says Passed.",
      ],
    },
    tips: ["A backup you have never restored is only a hope. Test one every month."],
  },
  {
    key: "tenants",
    title: "Tenants",
    icon: "building-2",
    href: "/tenants",
    group: "Administration",
    summary: "Keep the data of different organisations or branches apart inside one system.",
    who: "Admin only.",
    steps: [
      s(
        "Compare tenants",
        "Each card shows how many CIs, services and incidents belong to it.",
        "main [data-slot=card]",
      ),
      s(
        "Switch to one",
        "Every page then shows only that tenant's data, until you switch back.",
        button("Switch to tenant"),
      ),
      s(
        "Pause a tenant",
        "Switch Active off to remove it from the tenant menu. Its data is kept.",
        "main label::Active",
      ),
      s(
        "Use the menu",
        "The same choice is always available in the header.",
        "header button::Tenant",
      ),
      s(
        "Add a tenant",
        "Enter a name, a short code and a contact. New tenants start empty.",
        button("Add tenant"),
      ),
    ],
    practice: {
      goal: "See the system as a branch office.",
      steps: [
        "Select Switch to tenant on Regional Branches.",
        "Open the Dashboard and note that the totals are smaller.",
        "Choose All tenants in the header to go back.",
      ],
    },
    tips: ["If records seem to be missing, check the tenant menu first."],
  },
  {
    key: "security",
    title: "Security & Credentials",
    icon: "lock",
    href: "/security",
    group: "Administration",
    summary:
      "Holds the accounts that discovery scans use to sign in, and reminds you when a secret needs changing. Use invented values only in this demo.",
    who: "Admin only.",
    terms: [
      ["Credential", "A username with a password, key or token."],
      ["Rotate", "Replace a secret with a new one."],
    ],
    steps: [
      s(
        "Review the security settings",
        "Shows how data is protected and the sign-in rules. These are examples in this demo.",
        "main .grid",
      ),
      s(
        "Open the vault",
        "Lists each credential, what kind it is and when it is due to be changed. Red means overdue.",
        card("Credential vault"),
      ),
      s(
        "Reveal a secret",
        "Secrets stay hidden until you select the eye. Hide them again when you are finished.",
        "main button[aria-label='Reveal secret']",
      ),
      s("Rotate", "Creates a new secret and restarts the countdown.", button("Rotate")),
      s(
        "Add a credential",
        "Enter a name, kind and username. A demo secret is created for you.",
        button("Add credential"),
      ),
    ],
    practice: {
      goal: "Clear an overdue rotation.",
      steps: [
        "Find the credential marked overdue in red.",
        "Select Rotate.",
        "Check that the warning at the top has gone.",
      ],
    },
    tips: [
      "Never type a real password here. Demo data is stored unencrypted in your browser.",
      "You cannot delete a credential while a scan uses it.",
    ],
  },
  {
    key: "health",
    title: "System Health (HA)",
    icon: "heart-pulse",
    href: "/health",
    group: "Administration",
    summary:
      "Shows the servers that run the CMDB itself, and lets you practise what happens when one fails. This is simulated.",
    who: "Admin only.",
    terms: [
      [
        "High availability (HA)",
        "Running more than one server, so the system stays up if one fails.",
      ],
      ["Primary and standby", "The primary does the work. The standby is ready to take over."],
      ["Witness", "A third server that helps decide which one should be in charge."],
      ["Failover", "The standby taking over from the primary."],
    ],
    steps: [
      s(
        "Read the overall state",
        "Healthy means all servers are working and copies are up to date.",
        "main [role=status]",
      ),
      s(
        "Check each server",
        "The outlined card is the primary. Watch for CPU or memory above 85%.",
        "main [data-slot=card]",
      ),
      s(
        "Practise a failover",
        "The primary goes offline, the witness confirms, and the standby takes over. A log lists each step.",
        button("Simulate failover"),
      ),
      s(
        "Recover afterwards",
        "The server that failed shows a Recover node button. Until you use it, there is no spare.",
        "main [role=status]",
      ),
    ],
    practice: {
      goal: "Complete a failover drill.",
      steps: [
        "Select Simulate failover, then Start failover.",
        "Read the log as each step appears.",
        "Note which server is now primary.",
        "Select Recover node on the one that went offline.",
      ],
    },
    tips: ["Run a drill twice a year so the team knows what to expect."],
  },
  {
    key: "settings",
    title: "Settings",
    icon: "settings",
    href: "/settings",
    group: "Administration",
    summary:
      "Change the language and appearance, control how the demo behaves, and put the sample data back.",
    who: "Everyone. These settings apply only to your browser.",
    steps: [
      s(
        "Choose a language",
        "Switch between English and Khmer. Menus and common labels are translated, while detailed text stays in English for now.",
        card("Language"),
      ),
      s("Choose the appearance", "Dark, light, or follow your computer.", card("Appearance")),
      s(
        "Set preferences",
        "Compact tables fits more rows on the screen. Simulated network delay makes the demo feel like a real server.",
        card("Preferences"),
      ),
      s(
        "Practise with errors",
        "Simulated errors makes about one request in four fail, so you can see the error messages and the Try again button.",
        "main label::Simulated errors",
      ),
      s(
        "Reset the demo",
        "Brings back the original sample data and removes everything you changed. This cannot be undone.",
        card("Demo data"),
      ),
    ],
    practice: {
      goal: "See how the system handles a failure.",
      steps: [
        "Turn on Simulated errors.",
        "Open a few pages until one shows an error, then select Try again.",
        "Come back and turn Simulated errors off.",
      ],
    },
    tips: ["Reset the demo data before you show the system to someone new."],
  },
  {
    key: "governance",
    title: "Governance Center",
    icon: "landmark",
    href: "/governance",
    group: "Governance",
    summary:
      "Shows whether the CMDB is being run well: goals, ownership, policy, process, audits and training in one place.",
    who: "Everyone can view. Admin, CMDB Manager and Auditor can edit.",
    terms: [
      ["Ownership coverage", "The share of live CIs that have an owner. The target is 95%."],
      [
        "Update process compliance",
        "The share of completed changes where the CI record was updated within 48 hours.",
      ],
    ],
    steps: [
      s(
        "Check the four measures",
        "Green is on target, amber needs work and red needs action.",
        "main .grid",
      ),
      s(
        "Objectives",
        "Tick a goal when it is met. Add new ones at the bottom. They are due in 90 days.",
        tab("Objectives"),
        "tab=objectives",
      ),
      s(
        "Ownership",
        "Lists every live CI with no owner, and lets you assign one on the spot.",
        tab("Ownership"),
        "tab=ownership",
      ),
      s(
        "Policy",
        "The rules for what belongs in the CMDB and how data is kept. Edit the text and save. The date and your name are recorded.",
        tab("Policy"),
        "tab=policy",
      ),
      s(
        "Update process",
        "Shows, for each completed change, whether someone updated the record in time.",
        tab("Update process"),
        "tab=process",
      ),
      s(
        "Audits",
        "Plan one check per quarter and record how accurate the data was.",
        tab("Audits"),
        "tab=audits",
      ),
      s(
        "Training",
        "Track how many people in each team have finished their course. Select Record one as each person completes it.",
        tab("Training"),
        "tab=training",
      ),
    ],
    practice: {
      goal: "Improve ownership coverage.",
      steps: [
        "Note the CI ownership figure at the top.",
        "Open the Ownership tab.",
        "Assign owners to five CIs.",
        "Check that the figure has gone up.",
      ],
    },
    tips: [
      "Review this page in a monthly meeting with the owners of each area.",
      "Open in CI Explorer lets you assign many owners at once.",
    ],
  },
];

export const GUIDE_MAP = Object.fromEntries(GUIDES.map((g) => [g.key, g])) as Record<
  GuideKey,
  Guide
>;
export const GUIDE_GROUPS = [...new Set(GUIDES.map((g) => g.group))];
