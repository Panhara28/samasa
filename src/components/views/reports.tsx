"use client";
import { FileSpreadsheet, FileText, Loader2, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { FormRow, SimpleSelect } from "@/components/cmdb/controls";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUrlState } from "@/hooks/use-url-state";
import { SUBJECT_LABEL } from "@/lib/audit";
import { runAction } from "@/lib/actions";
import { sleep } from "@/lib/api";
import { cvssLabel, isStale, missingFields, fieldLabel } from "@/lib/domain";
import { downloadCsv } from "@/lib/export";
import { daysUntil, fmtDate, fmtDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CI_STATUSES, ENVIRONMENTS, type Database } from "@/types";

const KEYS = [
  "cis",
  "ciTypes",
  "users",
  "audit",
  "licenses",
  "vulnerabilities",
  "changes",
  "tenants",
] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
type Row = Record<string, string | number>;
interface ReportDef {
  id: string;
  name: string;
  icon: string;
  text: string;
  rows: (d: Data) => Row[];
}
const owner = (d: Data, id: string | null) =>
  d.users.find((u) => u.id === id)?.name ?? "Unassigned";
const typeName = (d: Data, id: string) => d.ciTypes.find((t) => t.id === id)?.name ?? id;
const REPORTS: ReportDef[] = [
  {
    id: "inventory",
    name: "Asset inventory",
    icon: "boxes",
    text: "Every CI with type, status, owner and location",
    rows: (d) =>
      d.cis.map((c) => ({
        ID: c.id,
        Name: c.name,
        Type: typeName(d, c.typeId),
        Status: c.status,
        Environment: c.environment,
        Owner: owner(d, c.ownerId),
        Location: c.location || "Not set",
      })),
  },
  {
    id: "ownership",
    name: "Ownership gaps",
    icon: "users",
    text: "CIs without an accountable owner",
    rows: (d) =>
      d.cis
        .filter((c) => !c.ownerId)
        .map((c) => ({
          ID: c.id,
          Name: c.name,
          Type: typeName(d, c.typeId),
          Environment: c.environment,
          Status: c.status,
        })),
  },
  {
    id: "completeness",
    name: "Data completeness",
    icon: "badge-check",
    text: "Incomplete or stale records and what is missing",
    rows: (d) =>
      d.cis
        .filter((c) => c.completenessScore < 100 || isStale(c))
        .map((c) => ({
          Name: c.name,
          Type: typeName(d, c.typeId),
          Score: c.completenessScore,
          Missing:
            missingFields(
              c,
              d.ciTypes.find((t) => t.id === c.typeId),
            ).join(", ") || "None",
          Stale: isStale(c) ? "Yes" : "No",
        })),
  },
  {
    id: "changes",
    name: "Change control",
    icon: "git-pull-request",
    text: "Changes with risk, approver and outcome",
    rows: (d) =>
      d.changes.map((c) => ({
        ID: c.id,
        Title: c.title,
        Type: c.type,
        Risk: c.riskScore,
        State: c.state,
        Approver: c.approverId ? owner(d, c.approverId) : "Waiting",
        Planned: fmtDate(c.plannedStart),
      })),
  },
  {
    id: "audit",
    name: "Audit log",
    icon: "history",
    text: "Configuration changes by user",
    rows: (d) =>
      d.audit.map((a) => ({
        When: fmtDateTime(a.timestamp),
        Item: a.subjectName,
        Kind: SUBJECT_LABEL[a.subject],
        Action: humanize(a.action),
        Field: a.field ? fieldLabel(a.field, d.ciTypes) : "",
        Old: a.oldValue ?? "",
        New: a.newValue ?? "",
        User: owner(d, a.userId),
      })),
  },
  {
    id: "licenses",
    name: "License compliance",
    icon: "key-round",
    text: "Seat usage against entitlement, and expiry",
    rows: (d) =>
      d.licenses.map((l) => ({
        Name: l.name,
        Vendor: l.vendor,
        Used: l.seatsUsed,
        Owned: l.seatsTotal,
        Compliant: l.seatsUsed <= l.seatsTotal ? "Yes" : "No",
        Expiry: fmtDate(l.expiry),
        "Days left": daysUntil(l.expiry),
      })),
  },
  {
    id: "vulnerabilities",
    name: "Vulnerability exposure",
    icon: "shield-alert",
    text: "Open CVEs and how many CIs they affect",
    rows: (d) =>
      d.vulnerabilities
        .filter((v) => v.status !== "Patched")
        .map((v) => ({
          CVE: v.cve,
          Title: v.title,
          CVSS: v.cvss,
          Severity: cvssLabel(v.cvss),
          Software: `${v.software} ${v.affectedVersion}`,
          // Only CIs of the tenants in view, like the Vulnerabilities page.
          "Affected CIs": v.affectedCiIds.filter((id) => d.cis.some((c) => c.id === id)).length,
          Status: v.status,
        })),
  },
];
const COLUMNS = [
  "ID",
  "Name",
  "Type",
  "Status",
  "Environment",
  "Owner",
  "Location",
  "IP address",
  "Source",
  "Lifecycle",
  "Warranty",
  "Completeness",
] as const;

/** Opens the browser print dialog with a clean document; "Save as PDF" is available there. */
function printReport(title: string, rows: Row[]) {
  const frame = document.createElement("iframe");
  frame.style.display = "none";
  document.body.append(frame);
  const doc = frame.contentDocument;
  if (!doc || !frame.contentWindow) return;
  const style = doc.createElement("style");
  style.textContent =
    "body{font:12px system-ui;margin:24px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:5px;text-align:left}";
  doc.head.append(style);
  const h = doc.createElement("h1");
  h.textContent = title;
  const p = doc.createElement("p");
  p.textContent = `Simulated data. Generated ${fmtDateTime(new Date().toISOString())}. ${rows.length} rows.`;
  const table = doc.createElement("table");
  const add = (cells: (string | number)[], tag: "td" | "th") => {
    const tr = doc.createElement("tr");
    cells.forEach((c) => {
      const el = doc.createElement(tag);
      el.textContent = String(c);
      tr.append(el);
    });
    table.append(tr);
  };
  add(Object.keys(rows[0] ?? {}), "th");
  rows.slice(0, 500).forEach((r) => add(Object.values(r), "td"));
  doc.body.append(h, p, table);
  frame.contentWindow.onafterprint = () => frame.remove();
  frame.contentWindow.print();
}
function Reports({ data }: { data: Data }) {
  const url = useUrlState();
  const [busy, setBusy] = useState(false);
  const [b, setB] = useState({ type: "all", env: "all", status: "all" });
  const [cols, setCols] = useState<string[]>(["Name", "Type", "Status", "Owner"]);
  const id = url.get("report", "inventory");
  const custom = id === "custom";
  const def = REPORTS.find((r) => r.id === id) ?? REPORTS[0];
  const rows = useMemo<Row[]>(() => {
    if (!custom) return def.rows(data);
    return data.cis
      .filter(
        (c) =>
          (b.type === "all" || c.typeId === b.type) &&
          (b.env === "all" || c.environment === b.env) &&
          (b.status === "all" || c.status === b.status),
      )
      .map((c) => {
        const all: Row = {
          ID: c.id,
          Name: c.name,
          Type: typeName(data, c.typeId),
          Status: c.status,
          Environment: c.environment,
          Owner: owner(data, c.ownerId),
          Location: c.location || "Not set",
          "IP address": c.ipAddress,
          Source: c.source,
          Lifecycle: c.lifecycleStage,
          Warranty: fmtDate(c.warrantyExpiry),
          Completeness: c.completenessScore,
        };
        return Object.fromEntries(COLUMNS.filter((k) => cols.includes(k)).map((k) => [k, all[k]]));
      });
  }, [custom, def, data, b, cols]);
  const name = custom ? "Custom report" : def.name;
  const heads = Object.keys(rows[0] ?? {});
  const open = async (next: string) => {
    setBusy(true);
    url.set({ report: next });
    await sleep(350);
    setBusy(false);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[17rem_1fr] lg:items-start">
      <nav aria-label="Reports" className="glass flex flex-col gap-1 p-2 text-sm">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-current={!custom && r.id === def.id}
            onClick={() => void open(r.id)}
            className={cn(
              "flex gap-2.5 rounded-lg border border-transparent p-2.5 text-left hover:bg-muted focus-visible:outline-2",
              !custom && r.id === def.id && "border-border bg-muted",
            )}
          >
            <Icon name={r.icon} className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="block font-medium">{r.name}</span>
              <span className="text-xs text-muted-foreground">{r.text}</span>
            </span>
          </button>
        ))}
        <Button
          variant={custom ? "secondary" : "outline"}
          className="mt-1"
          onClick={() => void open("custom")}
        >
          <Play />
          Build your own
        </Button>
      </nav>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {name}
            {busy && <Loader2 className="size-4 animate-spin" />}
          </CardTitle>
          <CardDescription>{rows.length} rows</CardDescription>
          <CardAction className="flex gap-2">
            <Button
              variant="outline"
              disabled={!rows.length}
              onClick={() =>
                void runAction(
                  async () => downloadCsv(`${id}-report.csv`, rows),
                  "Report exported as CSV",
                  name,
                )
              }
            >
              <FileSpreadsheet />
              CSV
            </Button>
            <Button
              variant="outline"
              disabled={!rows.length}
              onClick={() =>
                void runAction(
                  async () => printReport(name, rows),
                  "Report ready to print",
                  "Choose Save as PDF in the print dialog.",
                )
              }
            >
              <FileText />
              PDF
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {custom && (
            <div className="rounded-xl border p-3">
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <FormRow label="CI type">
                  {(x) => (
                    <SimpleSelect
                      id={x}
                      value={b.type}
                      onChange={(type) => setB({ ...b, type })}
                      options={[
                        { value: "all", label: "All types" },
                        ...data.ciTypes.map((t) => ({ value: t.id, label: t.name })),
                      ]}
                    />
                  )}
                </FormRow>
                <FormRow label="Environment">
                  {(x) => (
                    <SimpleSelect
                      id={x}
                      value={b.env}
                      onChange={(env) => setB({ ...b, env })}
                      options={[
                        { value: "all", label: "All environments" },
                        ...ENVIRONMENTS.map((e) => ({ value: e, label: e })),
                      ]}
                    />
                  )}
                </FormRow>
                <FormRow label="Status">
                  {(x) => (
                    <SimpleSelect
                      id={x}
                      value={b.status}
                      onChange={(status) => setB({ ...b, status })}
                      options={[
                        { value: "all", label: "All statuses" },
                        ...CI_STATUSES.map((e) => ({ value: e, label: e })),
                      ]}
                    />
                  )}
                </FormRow>
              </div>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Columns</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {COLUMNS.map((c) => (
                    <label key={c} className="flex items-center gap-2">
                      <Checkbox
                        checked={cols.includes(c)}
                        onCheckedChange={(v) =>
                          setCols(v ? [...cols, c] : cols.filter((x) => x !== c))
                        }
                      />
                      {c}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          {rows.length && heads.length ? (
            <div
              className={cn("max-h-[34rem] overflow-auto rounded-xl border", busy && "opacity-50")}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    {heads.map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, 60).map((r, i) => (
                    <TableRow key={i}>
                      {heads.map((h) => (
                        <TableCell key={h} className="max-w-64 truncate">
                          {r[h]}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState
              title="No rows in this report"
              text={
                custom ? "Loosen the filters or pick a column." : "That is good news for this one."
              }
            />
          )}
          {rows.length > 60 && (
            <p className="text-xs text-muted-foreground">
              Preview of the first 60 rows. CSV contains all {rows.length}; PDF is limited to 500.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
export const ReportsView = () => (
  <Resource keys={KEYS}>{(data) => <Reports data={data} />}</Resource>
);
