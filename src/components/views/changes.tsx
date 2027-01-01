"use client";
import { UrlSearch } from "@/components/cmdb/url-search";
import { useTenant } from "@/hooks/use-tenant";
import { Check, Loader2, Plus, Rocket, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CiLink,
  CiPicker,
  Details,
  FacetFilter,
  FormRow,
  Meter,
  SimpleSelect,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { DateField } from "@/components/cmdb/ci-form";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Stepper } from "@/components/cmdb/stepper";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { changesApi, decideChange, getActor, nextTicketId, nowIso, sleep } from "@/lib/api";
import { analyseImpact, riskLabel, type ImpactResult, type Neighbour } from "@/lib/domain";
import { fmtDate, fmtDateTime, humanize } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CHANGE_STATES, type Change, type Database } from "@/types";

const KEYS = ["changes", "cis", "relationships", "services", "users"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;

function Hops({ title, hint, list }: { title: string; hint: string; list: Neighbour[] }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="font-medium">
        {title} <span className="text-muted-foreground">{list.length}</span>
      </p>
      <p className="mb-2 text-xs text-muted-foreground">{hint}</p>
      <ul className="max-h-44 overflow-y-auto">
        {list.map((n) => (
          <li key={n.id} className="flex items-center gap-2 border-b py-1.5 last:border-0">
            <CiLink id={n.id} className="flex-1" />
            <span className="text-xs text-muted-foreground">
              {humanize(n.via)}, {n.depth} {n.depth === 1 ? "hop" : "hops"}
            </span>
          </li>
        ))}
        {!list.length && <li className="text-muted-foreground">None</li>}
      </ul>
    </div>
  );
}
export function Impact({ result }: { result: ImpactResult }) {
  const label = riskLabel(result.riskScore);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="rounded-xl border p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-medium">Risk score</span>
          <span className="flex items-center gap-2">
            <span className="text-lg font-semibold tabular-nums">{result.riskScore}</span>
            <StatusBadge value={label} />
          </span>
        </div>
        <Meter
          label="Risk score"
          value={result.riskScore}
          tone={label === "High" ? "crit" : label === "Medium" ? "warn" : "ok"}
        />
      </div>
      <div className="rounded-xl border p-3">
        <p className="mb-2 font-medium">
          Business services at risk{" "}
          <span className="text-muted-foreground">{result.services.length}</span>
        </p>
        {result.services.length ? (
          <div className="flex flex-wrap gap-2">
            {result.services.map((s) => (
              <span
                key={s.id}
                className="flex items-center gap-2 rounded-full border py-0.5 pr-1 pl-2.5"
              >
                {s.name}
                <StatusBadge value={s.criticality} />
              </span>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">No business service depends on these CIs.</p>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Hops title="Upstream" hint="Could break if this change fails" list={result.upstream} />
        <Hops title="Downstream" hint="What these CIs rely on" list={result.downstream} />
      </div>
    </div>
  );
}

function NewChange({ data, onClose }: { data: Data; onClose: () => void }) {
  const { forNew } = useTenant();
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    title: "",
    description: "",
    type: "Normal" as Change["type"],
    ciIds: [] as string[],
    start: "",
    end: "",
  });
  const bad = {
    title: f.title.trim().length < 5 ? "Use at least 5 characters" : "",
    ci: f.ciIds.length ? "" : "Pick at least one CI",
    start: f.start ? "" : "Pick a start date",
    end: !f.end ? "Pick an end date" : f.end < f.start ? "End must not be before start" : "",
  };
  const result = useMemo(
    () => analyseImpact(f.ciIds, data.cis, data.relationships, data.services, f.type),
    [f.ciIds, f.type, data],
  );
  const analyse = async () => {
    setTried(true);
    if (Object.values(bad).some(Boolean)) return;
    setBusy(true);
    await sleep(700);
    setBusy(false);
    setStep(1);
  };
  const submit = async () => {
    setBusy(true);
    const row: Change = {
      id: nextTicketId("changes"),
      title: f.title.trim(),
      description: f.description,
      type: f.type,
      ciIds: f.ciIds,
      impactedCiIds: result.upstream.map((n) => n.id),
      impactedServiceIds: result.services.map((s) => s.id),
      riskScore: result.riskScore,
      state: "Pending",
      requesterId: getActor().user.id,
      approverId: null,
      decisionNote: null,
      plannedStart: new Date(f.start).toISOString(),
      plannedEnd: new Date(f.end).toISOString(),
      createdAt: nowIso(),
      tenantId: data.cis.find((c) => c.id === f.ciIds[0])?.tenantId ?? forNew,
    };
    if (
      await runAction(() => changesApi.create(row), `${row.id} submitted for approval`, row.title)
    )
      onClose();
    setBusy(false);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New change request</DialogTitle>
          <DialogDescription className="sr-only">
            Describe the change, review the impact, then submit.
          </DialogDescription>
        </DialogHeader>
        <Stepper steps={["Details", "Impact analysis"]} current={step} />
        {step === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow
              label="Title"
              required
              error={tried ? bad.title : ""}
              className="sm:col-span-2"
            >
              {(id) => (
                <Input
                  id={id}
                  autoFocus
                  value={f.title}
                  onChange={(e) => setF({ ...f, title: e.target.value })}
                  placeholder="Upgrade firmware on pnh-fw-01"
                />
              )}
            </FormRow>
            <FormRow
              label="CIs to change"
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
                />
              )}
            </FormRow>
            <FormRow label="Type" className="sm:col-span-2">
              {(id) => (
                <SimpleSelect
                  id={id}
                  value={f.type}
                  onChange={(v) => setF({ ...f, type: v as Change["type"] })}
                  options={toOptions(["Standard", "Normal", "Emergency"])}
                />
              )}
            </FormRow>
            <FormRow label="Planned start" required error={tried ? bad.start : ""}>
              {(id) => (
                <DateField id={id} value={f.start} onChange={(start) => setF({ ...f, start })} />
              )}
            </FormRow>
            <FormRow label="Planned end" required error={tried ? bad.end : ""}>
              {(id) => <DateField id={id} value={f.end} onChange={(end) => setF({ ...f, end })} />}
            </FormRow>
            <FormRow label="Plan and rollback" className="sm:col-span-2">
              {(id) => (
                <Textarea
                  id={id}
                  rows={3}
                  value={f.description}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                />
              )}
            </FormRow>
          </div>
        ) : (
          <Impact result={result} />
        )}
        <DialogFooter>
          {step === 1 && (
            <Button variant="outline" onClick={() => setStep(0)}>
              Back
            </Button>
          )}
          <Button disabled={busy} onClick={() => void (step === 0 ? analyse() : submit())}>
            {busy && <Loader2 className="animate-spin" />}
            {step === 0 ? "Analyse impact" : "Submit for approval"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangeSheet({
  change,
  data,
  onClose,
}: {
  change: Change;
  data: Data;
  onClose: () => void;
}) {
  const { can, user } = usePermissions();
  // Someone else has to decide: the requester sees why instead of the buttons.
  const own = change.requesterId === user.id;
  const [note, setNote] = useState("");
  const result = useMemo(
    () => ({
      ...analyseImpact(change.ciIds, data.cis, data.relationships, data.services, change.type),
      riskScore: change.riskScore,
    }),
    [change, data],
  );
  const flow =
    change.state === "Rejected"
      ? ["Submitted", "Rejected"]
      : // The step being waited for says so, so a pending change doesn't read as approved.
        [
          "Submitted",
          change.state === "Pending" ? "Awaiting approval" : "Approved",
          change.state === "Approved" ? "Awaiting implementation" : "Implemented",
        ];
  const step = { Pending: 1, Approved: 2, Rejected: 2, Implemented: 3 }[change.state];
  const decide = (state: Change["state"], msg: string) =>
    void runAction(
      () => decideChange(change.id, state, note.trim() || change.decisionNote),
      msg,
      change.id,
    );
  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent className="w-full! gap-0 sm:max-w-2xl!">
        <SheetHeader className="pr-12">
          <SheetDescription className="font-mono text-xs">{change.id}</SheetDescription>
          <SheetTitle>{change.title}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
          <Stepper steps={flow} current={step} />
          <p className="text-muted-foreground">{change.description || "No description."}</p>
          <Details
            rows={[
              ["Status", <StatusBadge key="s" value={change.state} />],
              ["Type", change.type],
              ["Requested by", <UserName key="r" id={change.requesterId} />],
              [
                "Decided by",
                change.approverId ? <UserName key="a" id={change.approverId} /> : "Waiting",
              ],
              ["Starts", fmtDateTime(change.plannedStart)],
              ["Ends", fmtDateTime(change.plannedEnd)],
            ]}
          />
          {change.decisionNote && (
            <p className="rounded-xl border bg-muted/40 p-3">
              <span className="text-muted-foreground">Decision note: </span>
              {change.decisionNote}
            </p>
          )}
          <div>
            <p className="mb-2 font-medium">CIs being changed</p>
            <div className="flex flex-wrap gap-4">
              {change.ciIds.map((id) => (
                <CiLink key={id} id={id} />
              ))}
            </div>
          </div>
          <Impact result={result} />
        </div>
        {change.state === "Pending" && (
          <SheetFooter className="border-t">
            {can("approve") && own ? (
              <p className="text-muted-foreground">
                You requested this change, so another CMDB Manager or Admin has to decide.
              </p>
            ) : can("approve") ? (
              <>
                <Textarea
                  aria-label="Decision note"
                  rows={2}
                  placeholder="Decision note (required to reject)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    className="flex-1"
                    disabled={!note.trim()}
                    onClick={() => decide("Rejected", "Change rejected")}
                  >
                    <X />
                    Reject
                  </Button>
                  <Button className="flex-1" onClick={() => decide("Approved", "Change approved")}>
                    <Check />
                    Approve
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                Waiting for a CMDB Manager or Admin to decide.
              </p>
            )}
          </SheetFooter>
        )}
        {change.state === "Approved" && can("approve") && (
          <SheetFooter className="border-t">
            <Button onClick={() => decide("Implemented", "Marked as implemented")}>
              <Rocket />
              Mark as implemented
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Changes({ data }: { data: Data }) {
  const t = useT();
  const url = useUrlState();
  const { can } = usePermissions();
  const q = url.get("q").toLowerCase();
  const state = url.get("state");
  const rows = useMemo(
    () =>
      data.changes.filter(
        (c) =>
          (!q || `${c.id} ${c.title}`.toLowerCase().includes(q)) &&
          (!state || state.split(",").includes(c.state)),
      ),
    [data.changes, q, state],
  );
  const columns = useMemo<Column<Change>[]>(
    () => [
      {
        id: "title",
        header: "Change",
        value: (c) => c.title,
        cell: (c) => (
          <span>
            <span className="block truncate font-medium">{c.title}</span>
            <span className="font-mono text-[11px] text-muted-foreground">{c.id}</span>
          </span>
        ),
      },
      { id: "type", header: "Type", value: (c) => c.type },
      {
        id: "risk",
        header: "Risk",
        value: (c) => c.riskScore,
        cell: (c) => (
          <span className="flex items-center gap-2">
            <span className="w-6 tabular-nums">{c.riskScore}</span>
            <StatusBadge value={riskLabel(c.riskScore)} />
          </span>
        ),
      },
      {
        id: "impact",
        header: "Impacted CIs",
        value: (c) => c.impactedCiIds.length,
        align: "right",
      },
      {
        id: "state",
        header: "Status",
        value: (c) => c.state,
        cell: (c) => <StatusBadge value={c.state} />,
      },
      {
        id: "start",
        header: "Planned start",
        value: (c) => c.plannedStart,
        cell: (c) => fmtDate(c.plannedStart),
      },
      {
        id: "by",
        header: "Requested by",
        value: (c) => data.users.find((u) => u.id === c.requesterId)?.name ?? "",
      },
    ],
    [data.users],
  );
  const open = data.changes.find((c) => c.id === url.get("id"));
  return (
    <>
      {can("tickets") && (
        <PageActions>
          <Button onClick={() => url.set({ new: "1" })}>
            <Plus />
            {t("New change")}
          </Button>
        </PageActions>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CHANGE_STATES.map((s) => {
          const on = state === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => url.set({ state: on ? null : s })}
              className={cn(
                "glass flex items-center justify-between p-3.5 focus-visible:outline-2",
                on && "border-primary/60!",
              )}
            >
              <StatusBadge value={s} />
              <span className="text-xl font-semibold tabular-nums">
                {data.changes.filter((c) => c.state === s).length}
              </span>
            </button>
          );
        })}
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        onRowClick={(c) => url.set({ id: c.id })}
        toolbar={
          <>
            <UrlSearch
              aria-label="Search changes"
              placeholder="Search changes…"
              className="w-full sm:w-60"
            />
            <FacetFilter
              label="Status"
              options={toOptions(CHANGE_STATES)}
              selected={url.list("state")}
              onChange={(v) => url.set({ state: v.join(",") })}
            />
          </>
        }
        empty={
          <EmptyState
            title="No changes match"
            action={
              <Button variant="outline" onClick={() => url.set({ q: null, state: null })}>
                Clear filters
              </Button>
            }
          />
        }
      />
      {url.get("new") && can("tickets") && (
        <NewChange data={data} onClose={() => url.set({ new: null })} />
      )}
      {open && (
        <ChangeSheet
          key={open.id}
          change={open}
          data={data}
          onClose={() => url.set({ id: null })}
        />
      )}
    </>
  );
}
export const ChangesView = () => (
  <Resource keys={KEYS}>{(data) => <Changes data={data} />}</Resource>
);
