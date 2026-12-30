"use client";
import { Download, List, Table2 } from "lucide-react";
import { fieldLabel } from "@/lib/domain";
import { useMemo, useState } from "react";
import { AuditDiff } from "@/components/cmdb/audit-diff";
import { CiLink, Details, FacetFilter, toOptions, UserName } from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { downloadCsv } from "@/lib/export";
import { fmtDate, fmtDateTime, humanize } from "@/lib/format";
import { SUBJECT_LABEL, auditVisible } from "@/lib/audit";
import { AUDIT_ACTIONS, AUDIT_SUBJECTS, type AuditEvent, type Database } from "@/types";

const KEYS = ["audit", "users", "cis", "ciTypes"] as const;
function Audit({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const { can } = usePermissions();
  const url = useUrlState();
  const [open, setOpen] = useState<AuditEvent | null>(null);
  const [limit, setLimit] = useState(40);
  const view = url.get("view", "table");
  const q = url.get("q").toLowerCase();
  const actions = url.get("action");
  const kinds = url.get("kind");
  const users = url.get("user");
  const days = Number(url.get("days")) || 0;
  const rows = useMemo(() => {
    const since = days ? new Date(new Date().getTime() - days * 864e5).toISOString() : "";
    return data.audit.filter(
      (e) =>
        (!q ||
          `${e.subjectName} ${e.subjectId} ${e.field} ${e.oldValue} ${e.newValue}`
            .toLowerCase()
            .includes(q)) &&
        (!actions || actions.split(",").includes(e.action)) &&
        (!kinds || kinds.split(",").includes(e.subject)) &&
        (!users || users.split(",").includes(e.userId)) &&
        e.timestamp >= since,
    );
  }, [data.audit, q, actions, kinds, users, days]);
  const name = (id: string) => data.users.find((u) => u.id === id)?.name ?? id;
  const columns = useMemo<Column<AuditEvent>[]>(
    () => [
      {
        id: "when",
        header: "When",
        value: (e) => e.timestamp,
        cell: (e) => fmtDateTime(e.timestamp),
      },
      {
        id: "item",
        header: "Item",
        value: (e) => e.subjectName,
        cell: (e) =>
          e.subject === "ci" && e.action !== "delete" ? (
            <CiLink id={e.subjectId} />
          ) : (
            <span>
              <span className="font-medium">{e.subjectName}</span>
              <span className="ml-1.5 text-xs text-muted-foreground">
                {SUBJECT_LABEL[e.subject]}
              </span>
            </span>
          ),
      },
      {
        id: "action",
        header: "Action",
        value: (e) => e.action,
        cell: (e) => <StatusBadge value={e.action} />,
      },
      {
        id: "change",
        header: "Change",
        value: (e) => e.field ?? "",
        cell: (e) => <AuditDiff event={e} />,
      },
      {
        id: "user",
        header: "User",
        value: (e) => e.userId,
        cell: (e) => <UserName id={e.userId} />,
      },
    ],
    [],
  );
  const groups = useMemo(() => {
    const m = new Map<string, AuditEvent[]>();
    for (const e of rows.slice(0, limit)) {
      const d = fmtDate(e.timestamp);
      m.set(d, [...(m.get(d) ?? []), e]);
    }
    return [...m];
  }, [rows, limit]);
  const filters = (
    <>
      <Input
        aria-label="Search audit trail"
        placeholder="Item, field or value…"
        className="w-full sm:w-60"
        value={url.get("q")}
        onChange={(e) => url.set({ q: e.target.value })}
      />
      <FacetFilter
        label="Action"
        options={AUDIT_ACTIONS.map((a) => ({ value: a, label: humanize(a) }))}
        selected={url.list("action")}
        onChange={(v) => url.set({ action: v.join(",") })}
      />
      <FacetFilter
        label="Kind"
        options={AUDIT_SUBJECTS.filter((k) => auditVisible({ subject: k }, can)).map((k) => ({
          value: k,
          label: SUBJECT_LABEL[k],
        }))}
        selected={url.list("kind")}
        onChange={(v) => url.set({ kind: v.join(",") })}
      />
      <FacetFilter
        label="User"
        options={data.users.map((u) => ({ value: u.id, label: u.name }))}
        selected={url.list("user")}
        onChange={(v) => url.set({ user: v.join(",") })}
      />
      <FacetFilter
        label="Last days"
        options={toOptions(["1", "7", "30"])}
        selected={url.list("days")}
        onChange={(v) => url.set({ days: v.at(-1) })}
      />
    </>
  );
  const none = (
    <EmptyState
      title="No audit events match"
      text="Widen the date range or clear a filter."
      action={
        <Button
          variant="outline"
          onClick={() => url.set({ q: null, action: null, kind: null, user: null, days: null })}
        >
          Clear filters
        </Button>
      }
    />
  );
  return (
    <>
      <PageActions>
        <div role="group" aria-label="View" className="flex rounded-lg border p-0.5">
          <Button
            size="sm"
            variant={view === "table" ? "secondary" : "ghost"}
            aria-pressed={view === "table"}
            onClick={() => url.set({ view: null })}
          >
            <Table2 />
            Table
          </Button>
          <Button
            size="sm"
            variant={view === "timeline" ? "secondary" : "ghost"}
            aria-pressed={view === "timeline"}
            onClick={() => url.set({ view: "timeline" })}
          >
            <List />
            Timeline
          </Button>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            void runAction(
              async () =>
                downloadCsv(
                  "audit-trail.csv",
                  rows.map((e) => ({
                    when: e.timestamp,
                    item: e.subjectName,
                    kind: SUBJECT_LABEL[e.subject],
                    action: e.action,
                    field: e.field && fieldLabel(e.field, data.ciTypes),
                    old: e.oldValue,
                    new: e.newValue,
                    user: name(e.userId),
                  })),
                ),
              `Exported ${rows.length} events`,
            )
          }
        >
          <Download />
          Export
        </Button>
      </PageActions>
      {view === "table" ? (
        <DataTable
          rows={rows}
          columns={columns}
          toolbar={filters}
          onRowClick={setOpen}
          empty={none}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">{filters}</div>
          {groups.length === 0
            ? none
            : groups.map(([d, list]) => (
                <section key={d} className="glass p-4">
                  <h2 className="mb-2 text-sm font-medium">{d}</h2>
                  <ol className="ml-1.5 border-l">
                    {list.map((e) => (
                      <li key={e.id} className="relative py-2 pl-5">
                        <span className="absolute top-4 -left-1 size-2 rounded-full bg-primary" />
                        <button
                          type="button"
                          onClick={() => setOpen(e)}
                          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg text-left hover:bg-muted/50 focus-visible:outline-2"
                        >
                          <StatusBadge value={e.action} />
                          <span className="font-medium">{e.subjectName}</span>
                          <AuditDiff event={e} />
                          <span className="ml-auto text-xs text-muted-foreground">
                            {name(e.userId)}, {fmtDateTime(e.timestamp).split(", ")[1]}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
          {rows.length > limit && (
            <Button variant="outline" className="self-center" onClick={() => setLimit(limit + 40)}>
              Show older events
            </Button>
          )}
        </div>
      )}
      <Dialog
        open={open !== null}
        onOpenChange={(o) => {
          if (!o) setOpen(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.subjectName}</DialogTitle>
                <DialogDescription>
                  {SUBJECT_LABEL[open.subject]}, {fmtDateTime(open.timestamp)} by{" "}
                  {name(open.userId)}
                </DialogDescription>
              </DialogHeader>
              <Details
                rows={[
                  ["Action", <StatusBadge key="a" value={open.action} />],
                  ["Field", open.field ? fieldLabel(open.field, data.ciTypes) : "Whole record"],
                ]}
              />
              <div className="grid gap-2 font-mono text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-crit/30 bg-crit/10 p-3">
                  <p className="mb-1 font-sans text-crit">− Before</p>
                  <p className="break-words">{open.oldValue ?? "(nothing)"}</p>
                </div>
                <div className="rounded-lg border border-ok/30 bg-ok/10 p-3">
                  <p className="mb-1 font-sans text-ok">+ After</p>
                  <p className="break-words">{open.newValue ?? "(nothing)"}</p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
export const AuditTrailView = () => (
  <Resource keys={KEYS}>{(data) => <Audit data={data} />}</Resource>
);
