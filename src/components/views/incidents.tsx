"use client";
import { canUseTenant } from "@/lib/tenancy";
import { useTenant } from "@/hooks/use-tenant";
import { Loader2, Plus, Send } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CiLink,
  CiPicker,
  Details,
  FacetFilter,
  FormRow,
  SimpleSelect,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import {
  getActor,
  getDb,
  incidentsApi,
  linkIncidentToProblem,
  newId,
  nextTicketId,
  nowIso,
} from "@/lib/api";
import { fmtAgo, fmtDateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import {
  INCIDENT_STATUSES,
  PRIORITIES,
  type Database,
  type Incident,
  type IncidentStatus,
  type Priority,
} from "@/types";

const KEYS = ["incidents", "users", "cis", "problems"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const closed = (s: string) => s === "Resolved" || s === "Closed";
const PRANK: Record<Priority, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

function NewIncident({ onClose, data }: { onClose: () => void; data: Data }) {
  const { forNew } = useTenant();
  const people = data.users.filter(
    (u) => ["helpdesk", "owner", "manager"].includes(u.roleId) && u.active,
  );
  const [f, setF] = useState({
    title: "",
    description: "",
    priority: "Medium",
    assigneeId: "",
    ciIds: [] as string[],
  });
  // The incident goes to the tenant of its first CI, so only people of that tenant can take it.
  const rowTenant = data.cis.find((c) => c.id === f.ciIds[0])?.tenantId ?? forNew;
  const agents = people.filter((u) => canUseTenant(u, rowTenant));
  const assigneeId = agents.some((u) => u.id === f.assigneeId)
    ? f.assigneeId
    : (agents[0]?.id ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const bad = {
    title: f.title.trim().length < 5 ? "Use at least 5 characters" : "",
    ci: f.ciIds.length ? "" : "Link at least one CI",
  };
  const submit = async () => {
    setTried(true);
    if (bad.title || bad.ci) return;
    setBusy(true);
    const tenantId = getDb().cis.find((c) => c.id === f.ciIds[0])?.tenantId ?? forNew;
    const row: Incident = {
      id: nextTicketId("incidents"),
      title: f.title.trim(),
      description: f.description,
      priority: f.priority as Priority,
      status: "New",
      ciIds: f.ciIds,
      assigneeId,
      reporterId: getActor().user.id,
      problemId: null,
      createdAt: nowIso(),
      resolvedAt: null,
      comments: [],
      tenantId,
    };
    if (await runAction(() => incidentsApi.create(row), `${row.id} created`, row.title)) onClose();
    setBusy(false);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New incident</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Title" required error={tried ? bad.title : ""} className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                autoFocus
                value={f.title}
                onChange={(e) => setF({ ...f, title: e.target.value })}
                placeholder="What is broken?"
              />
            )}
          </FormRow>
          <FormRow
            label="Affected CIs"
            required
            error={tried ? bad.ci : ""}
            className="sm:col-span-2"
          >
            {(id) => (
              <CiPicker
                id={id}
                multiple
                value={f.ciIds}
                onChange={(ciIds) => setF({ ...f, ciIds })}
                placeholder="Link CIs…"
              />
            )}
          </FormRow>
          <FormRow label="Priority">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.priority}
                onChange={(v) => setF({ ...f, priority: v })}
                options={toOptions(PRIORITIES)}
              />
            )}
          </FormRow>
          <FormRow label="Assignee">
            {(id) => (
              <SimpleSelect
                id={id}
                value={assigneeId}
                onChange={(v) => setF({ ...f, assigneeId: v })}
                options={agents.map((u) => ({ value: u.id, label: u.name }))}
              />
            )}
          </FormRow>
          <FormRow label="Description" className="sm:col-span-2">
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
              />
            )}
          </FormRow>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {busy && <Loader2 className="animate-spin" />}Create incident
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IncidentSheet({ inc, data, onClose }: { inc: Incident; data: Data; onClose: () => void }) {
  const { can, user } = usePermissions();
  const [text, setText] = useState("");
  const edit = can("tickets");
  const save = (patch: Partial<Incident>, msg: string) =>
    void runAction(() => incidentsApi.update(inc.id, patch), msg, inc.id);
  const setProblem = (problemId: string) =>
    void runAction(() => linkIncidentToProblem(inc.id, problemId), "Linked to problem", problemId);
  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent className="w-full! gap-0 sm:max-w-xl!">
        <SheetHeader className="pr-12">
          <SheetDescription className="font-mono text-xs">{inc.id}</SheetDescription>
          <SheetTitle>{inc.title}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6">
          <p className="text-muted-foreground">{inc.description || "No description."}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label="Status">
              {(id) => (
                <SimpleSelect
                  id={id}
                  disabled={!edit}
                  value={inc.status}
                  options={toOptions(INCIDENT_STATUSES)}
                  onChange={(v) =>
                    save(
                      {
                        status: v as IncidentStatus,
                        resolvedAt: closed(v) ? (inc.resolvedAt ?? nowIso()) : null,
                      },
                      `Status set to ${v}`,
                    )
                  }
                />
              )}
            </FormRow>
            <FormRow label="Priority">
              {(id) => (
                <SimpleSelect
                  id={id}
                  disabled={!edit}
                  value={inc.priority}
                  options={toOptions(PRIORITIES)}
                  onChange={(v) => save({ priority: v as Priority }, `Priority set to ${v}`)}
                />
              )}
            </FormRow>
            <FormRow label="Assignee">
              {(id) => (
                <SimpleSelect
                  id={id}
                  disabled={!edit}
                  value={inc.assigneeId}
                  options={data.users
                    .filter((u) => u.active && canUseTenant(u, inc.tenantId))
                    .map((u) => ({ value: u.id, label: u.name }))}
                  onChange={(v) => save({ assigneeId: v }, "Assignee updated")}
                />
              )}
            </FormRow>
            <FormRow label="Problem">
              {(id) => (
                <SimpleSelect
                  id={id}
                  disabled={!edit}
                  placeholder="Not linked"
                  value={inc.problemId ?? ""}
                  options={data.problems.map((p) => ({ value: p.id, label: `${p.id} ${p.title}` }))}
                  onChange={setProblem}
                />
              )}
            </FormRow>
          </div>
          <Details
            rows={[
              ["Reported by", <UserName key="r" id={inc.reporterId} />],
              ["Opened", fmtDateTime(inc.createdAt)],
              ["Resolved", inc.resolvedAt ? fmtDateTime(inc.resolvedAt) : "Not yet"],
            ]}
          />
          <div>
            <p className="mb-2 font-medium">Affected CIs</p>
            {edit ? (
              <CiPicker
                multiple
                value={inc.ciIds}
                onChange={(ciIds) => save({ ciIds }, "Linked CIs updated")}
              />
            ) : (
              <ul>
                {inc.ciIds.map((id) => (
                  <li key={id}>
                    <CiLink id={id} />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-4">
              {edit && inc.ciIds.map((id) => <CiLink key={id} id={id} className="text-xs" />)}
            </div>
          </div>
          <div>
            <p className="mb-2 font-medium">Work log</p>
            <ul className="space-y-3">
              {inc.comments.map((c) => (
                <li key={c.id} className="rounded-xl border bg-muted/30 p-3">
                  <p className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <UserName id={c.userId} />
                    {fmtAgo(c.timestamp)}
                  </p>
                  {c.text}
                </li>
              ))}
              {!inc.comments.length && <li className="text-muted-foreground">No notes yet.</li>}
            </ul>
            {edit && (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  save(
                    {
                      comments: [
                        ...inc.comments,
                        { id: newId("C"), userId: user.id, text: text.trim(), timestamp: nowIso() },
                      ],
                    },
                    "Note added",
                  );
                  setText("");
                }}
              >
                <Input
                  aria-label="Add a note"
                  placeholder="Add a note…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <Button type="submit" size="icon" aria-label="Post note" disabled={!text.trim()}>
                  <Send />
                </Button>
              </form>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Incidents({ data }: { data: Data }) {
  const t = useT();
  const url = useUrlState();
  const { can } = usePermissions();
  const q = url.get("q").toLowerCase();
  const st = url.get("status");
  const pr = url.get("priority");
  const rows = useMemo(
    () =>
      data.incidents.filter(
        (i) =>
          (!q || `${i.id} ${i.title}`.toLowerCase().includes(q)) &&
          (!st || st.split(",").includes(i.status)) &&
          (!pr || pr.split(",").includes(i.priority)),
      ),
    [data.incidents, q, st, pr],
  );
  const columns = useMemo<Column<Incident>[]>(
    () => [
      {
        id: "title",
        header: "Incident",
        value: (i) => i.title,
        cell: (i) => (
          <span>
            <span className="block truncate font-medium">{i.title}</span>
            <span className="font-mono text-[11px] text-muted-foreground">{i.id}</span>
          </span>
        ),
      },
      {
        id: "priority",
        header: "Priority",
        value: (i) => PRANK[i.priority],
        cell: (i) => <StatusBadge value={i.priority} />,
      },
      {
        id: "status",
        header: "Status",
        value: (i) => i.status,
        cell: (i) => <StatusBadge value={i.status} />,
      },
      {
        id: "ci",
        header: "CI",
        value: (i) => i.ciIds[0] ?? "",
        cell: (i) => (i.ciIds[0] ? <CiLink id={i.ciIds[0]} /> : "–"),
      },
      {
        id: "assignee",
        header: "Assignee",
        value: (i) => data.users.find((u) => u.id === i.assigneeId)?.name ?? "",
      },
      {
        id: "opened",
        header: "Opened",
        value: (i) => i.createdAt,
        cell: (i) => fmtAgo(i.createdAt),
      },
      { id: "problem", header: "Problem", value: (i) => i.problemId ?? "–", hidden: true },
    ],
    [data.users],
  );
  const open = data.incidents.find((i) => i.id === url.get("id"));
  return (
    <>
      {can("tickets") && (
        <PageActions>
          <Button onClick={() => url.set({ new: "1" })}>
            <Plus />
            {t("New incident")}
          </Button>
        </PageActions>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        initialSort={{ id: "opened", desc: true }}
        onRowClick={(i) => url.set({ id: i.id })}
        toolbar={
          <>
            <Input
              aria-label="Search incidents"
              placeholder="Search incidents…"
              className="w-full sm:w-60"
              value={url.get("q")}
              onChange={(e) => url.set({ q: e.target.value })}
            />
            <FacetFilter
              label="Status"
              options={toOptions(INCIDENT_STATUSES)}
              selected={url.list("status")}
              onChange={(v) => url.set({ status: v.join(",") })}
            />
            <FacetFilter
              label="Priority"
              options={toOptions(PRIORITIES)}
              selected={url.list("priority")}
              onChange={(v) => url.set({ priority: v.join(",") })}
            />
          </>
        }
        empty={
          !data.incidents.length ? (
            <EmptyState title="No incidents yet" text="Report one when something breaks." />
          ) : (
            <EmptyState
              title="No incidents match"
              action={
                <Button
                  variant="outline"
                  onClick={() => url.set({ q: null, status: null, priority: null })}
                >
                  Clear filters
                </Button>
              }
            />
          )
        }
      />
      {url.get("new") && can("tickets") && (
        <NewIncident data={data} onClose={() => url.set({ new: null })} />
      )}
      {open && (
        <IncidentSheet key={open.id} inc={open} data={data} onClose={() => url.set({ id: null })} />
      )}
    </>
  );
}
export const IncidentsView = () => (
  <Resource keys={KEYS}>{(data) => <Incidents data={data} />}</Resource>
);
