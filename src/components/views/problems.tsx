"use client";
import { Plus, Repeat } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CiLink,
  Details,
  FormRow,
  SimpleSelect,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { getActor, mutate, nextTicketId, nowIso, problemsApi } from "@/lib/api";
import { fmtAgo } from "@/lib/format";
import { PROBLEM_STATUSES, type Database, type Problem, type ProblemStatus } from "@/types";

const KEYS = ["problems", "incidents", "cis", "users"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;

function ProblemSheet({ p, data, onClose }: { p: Problem; data: Data; onClose: () => void }) {
  const { can } = usePermissions();
  const edit = can("tickets");
  const [cause, setCause] = useState(p.rootCause);
  const [work, setWork] = useState(p.workaround);
  const linked = data.incidents.filter((i) => p.incidentIds.includes(i.id));
  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent className="w-full! gap-0 sm:max-w-xl!">
        <SheetHeader className="pr-12">
          <SheetDescription className="font-mono text-xs">{p.id}</SheetDescription>
          <SheetTitle>{p.title}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6">
          <FormRow label="Status">
            {(id) => (
              <SimpleSelect
                id={id}
                disabled={!edit}
                value={p.status}
                options={toOptions(PROBLEM_STATUSES)}
                onChange={(v) =>
                  void runAction(
                    () => problemsApi.update(p.id, { status: v as ProblemStatus }),
                    `Status set to ${v}`,
                    p.id,
                  )
                }
              />
            )}
          </FormRow>
          <Details
            rows={[
              ["Priority", <StatusBadge key="p" value={p.priority} />],
              ["Owner", <UserName key="o" id={p.ownerId} />],
              ["Opened", fmtAgo(p.createdAt)],
              ["CI", p.ciIds[0] ? <CiLink key="c" id={p.ciIds[0]} /> : "–"],
            ]}
          />
          <FormRow label="Root cause">
            {(id) => (
              <Textarea
                id={id}
                disabled={!edit}
                rows={3}
                placeholder="Not found yet"
                value={cause}
                onChange={(e) => setCause(e.target.value)}
              />
            )}
          </FormRow>
          <FormRow label="Workaround">
            {(id) => (
              <Textarea
                id={id}
                disabled={!edit}
                rows={3}
                value={work}
                onChange={(e) => setWork(e.target.value)}
              />
            )}
          </FormRow>
          {edit && (
            <Button
              disabled={cause === p.rootCause && work === p.workaround}
              onClick={() =>
                void runAction(
                  () => problemsApi.update(p.id, { rootCause: cause, workaround: work }),
                  "Analysis saved",
                  p.id,
                )
              }
            >
              Save analysis
            </Button>
          )}
          <div>
            <p className="mb-1 font-medium">
              Linked incidents <span className="text-muted-foreground">{linked.length}</span>
            </p>
            <ul>
              {linked.map((i) => (
                <li key={i.id} className="flex items-center gap-3 border-b py-2">
                  <Link
                    href={`/incidents?id=${i.id}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {i.title}
                  </Link>
                  <StatusBadge value={i.status} />
                </li>
              ))}
              {!linked.length && <li className="text-muted-foreground">None yet</li>}
            </ul>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
function Problems({ data }: { data: Data }) {
  const url = useUrlState();
  const { can } = usePermissions();
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of data.incidents)
      for (const id of i.ciIds) m.set(id, [...(m.get(id) ?? []), i.id]);
    return [...m].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length);
  }, [data.incidents]);
  const raise = (ciId: string, incidentIds: string[]) => {
    const ci = data.cis.find((c) => c.id === ciId);
    if (!ci) return;
    const id = nextTicketId("problems");
    const row: Problem = {
      id,
      title: `Recurring issue on ${ci.name}`,
      rootCause: "",
      workaround: "",
      status: "Open",
      priority: "High",
      ciIds: [ciId],
      incidentIds,
      ownerId: getActor().user.id,
      createdAt: nowIso(),
      tenantId: ci.tenantId,
    };
    void runAction(
      () =>
        mutate((db) => ({
          problems: [row, ...db.problems],
          incidents: db.incidents.map((i) =>
            incidentIds.includes(i.id) ? { ...i, problemId: id } : i,
          ),
        })),
      `${id} raised`,
      row.title,
    ).then((ok) => ok && url.set({ id }));
  };
  const columns = useMemo<Column<Problem>[]>(
    () => [
      {
        id: "title",
        header: "Problem",
        value: (p) => p.title,
        cell: (p) => (
          <span>
            <span className="block truncate font-medium">{p.title}</span>
            <span className="font-mono text-[11px] text-muted-foreground">{p.id}</span>
          </span>
        ),
      },
      {
        id: "priority",
        header: "Priority",
        value: (p) => p.priority,
        cell: (p) => <StatusBadge value={p.priority} />,
      },
      {
        id: "status",
        header: "Status",
        value: (p) => p.status,
        cell: (p) => <StatusBadge value={p.status} />,
      },
      { id: "inc", header: "Incidents", value: (p) => p.incidentIds.length, align: "right" },
      { id: "cause", header: "Root cause", value: (p) => p.rootCause || "Not found yet" },
      {
        id: "owner",
        header: "Owner",
        value: (p) => p.ownerId,
        cell: (p) => <UserName id={p.ownerId} />,
      },
    ],
    [],
  );
  const open = data.problems.find((p) => p.id === url.get("id"));
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Repeat className="size-4" />
            Recurring issues
          </CardTitle>
          <CardDescription>
            CIs with two or more incidents. Raise a problem to look for the root cause.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {groups.slice(0, 8).map(([id, list]) => {
            const p = data.problems.find((x) => x.ciIds.includes(id));
            return (
              <div key={id} className="flex flex-col gap-2 rounded-xl border bg-muted/20 p-3">
                <CiLink id={id} />
                <p className="text-muted-foreground">
                  <span className="text-lg font-semibold text-foreground">{list.length}</span>{" "}
                  incidents
                </p>
                {p ? (
                  <Button variant="outline" size="sm" onClick={() => url.set({ id: p.id })}>
                    Open {p.id}
                  </Button>
                ) : (
                  can("tickets") && (
                    <Button size="sm" variant="secondary" onClick={() => raise(id, list)}>
                      <Plus />
                      Raise problem
                    </Button>
                  )
                )}
              </div>
            );
          })}
          {!groups.length && <p className="text-muted-foreground">No CI has repeated incidents.</p>}
        </CardContent>
      </Card>
      <DataTable rows={data.problems} columns={columns} onRowClick={(p) => url.set({ id: p.id })} />
      {open && (
        <ProblemSheet key={open.id} p={open} data={data} onClose={() => url.set({ id: null })} />
      )}
    </>
  );
}
export const ProblemsView = () => (
  <Resource keys={KEYS}>{(data) => <Problems data={data} />}</Resource>
);
