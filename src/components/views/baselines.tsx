"use client";
import { Check, Plus, Undo2 } from "lucide-react";
import { fieldLabel } from "@/lib/domain";
import { useState } from "react";
import { CiLink, CiPicker, ConfirmButton, Stat, UserName } from "@/components/cmdb/controls";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { baselinesApi, newId, nowIso, resolveDrift } from "@/lib/api";
import { fmtAgo, fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database } from "@/types";

const KEYS = ["baselines", "drift", "cis", "ciTypes"] as const;
function Baselines({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { can, canCi, user } = usePermissions();
  const [creating, setCreating] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const open = data.drift.filter((d) => d.status === "Open");
  const b =
    data.baselines.find((x) => x.id === url.get("id")) ??
    data.baselines.find((x) => x.id === open[0]?.baselineId) ??
    data.baselines[0];
  const ci = data.cis.find((c) => c.id === b?.ciId);
  const diff =
    b && ci
      ? [...new Set([...Object.keys(b.snapshot), ...Object.keys(ci.attributes)])].map((k) => {
          const now = ci.attributes[k];
          const actual = now === null || now === undefined ? "(empty)" : String(now);
          const expected = b.snapshot[k] ?? "(empty)";
          return {
            k,
            expected,
            actual,
            same: expected === actual,
            event: open.find((d) => d.baselineId === b.id && d.field === k),
          };
        })
      : [];
  const create = () => {
    const c = data.cis.find((x) => x.id === pick[0]);
    if (!c) return;
    const id = newId("BSL");
    void runAction(
      () =>
        baselinesApi.create({
          id,
          name: `${c.name} baseline`,
          ciId: c.id,
          approvedBy: user.id,
          createdAt: nowIso(),
          tenantId: c.tenantId,
          snapshot: Object.fromEntries(
            Object.entries(c.attributes)
              .filter(([, v]) => v !== null)
              .map(([k, v]) => [k, String(v)]),
          ),
        }),
      "Baseline captured",
      c.name,
    ).then((ok) => ok && url.set({ id }));
    setCreating(false);
    setPick([]);
  };
  return (
    <>
      {can("approve") && (
        <PageActions>
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Capture baseline
          </Button>
        </PageActions>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Baselines" value={data.baselines.length} />
        <Stat label="Open drift" value={open.length} tone={open.length ? "warn" : "ok"} />
        <Stat label="Reverted" value={data.drift.filter((d) => d.status === "Reverted").length} />
        <Stat label="Accepted" value={data.drift.filter((d) => d.status === "Accepted").length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="glass flex max-h-[36rem] flex-col gap-1 overflow-y-auto p-2">
          {data.baselines.map((x) => {
            const n = open.filter((d) => d.baselineId === x.id);
            return (
              <button
                key={x.id}
                type="button"
                aria-current={x.id === b?.id}
                onClick={() => url.set({ id: x.id })}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border border-transparent p-2.5 text-left text-sm hover:bg-muted focus-visible:outline-2",
                  x.id === b?.id && "border-border bg-muted",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {data.cis.find((c) => c.id === x.ciId)?.name ?? x.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {n[0]
                      ? `Drift found ${fmtAgo(n[0].detectedAt)}`
                      : `Captured ${fmtDate(x.createdAt)}`}
                  </span>
                </span>
                {n[0] ? <StatusBadge value={n[0].severity} /> : <StatusBadge value="ok" />}
              </button>
            );
          })}
        </div>
        {b && ci ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>
                <CiLink id={ci.id} />
              </CardTitle>
              <CardDescription>
                Baseline from {fmtDate(b.createdAt)}, approved by <UserName id={b.approvedBy} />
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    <TableHead>Baseline</TableHead>
                    <TableHead>Current</TableHead>
                    <TableHead>
                      <span className="sr-only">Action</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {diff.map((d) => (
                    <TableRow key={d.k} className={cn(!d.same && "bg-warn/5")}>
                      <TableCell>{fieldLabel(d.k, data.ciTypes)}</TableCell>
                      <TableCell
                        className={cn(
                          "font-mono text-xs whitespace-normal",
                          !d.same && "text-crit",
                        )}
                      >
                        {!d.same && "− "}
                        {d.expected}
                      </TableCell>
                      <TableCell
                        className={cn("font-mono text-xs whitespace-normal", !d.same && "text-ok")}
                      >
                        {!d.same && "+ "}
                        {d.actual}
                      </TableCell>
                      <TableCell className="text-right">
                        {d.event && canCi("edit", ci) ? (
                          <span className="inline-flex gap-1.5">
                            {/* Accepting changes the approved baseline, so it needs approve. */}
                            {can("approve") && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  d.event &&
                                  void runAction(
                                    () =>
                                      resolveDrift(
                                        d.event as NonNullable<typeof d.event>,
                                        "Accepted",
                                      ),
                                    "Baseline updated",
                                    fieldLabel(d.k, data.ciTypes),
                                  )
                                }
                              >
                                <Check />
                                Accept
                              </Button>
                            )}
                            <ConfirmButton
                              size="sm"
                              variant="outline"
                              destructive={false}
                              title="Revert to baseline?"
                              text={`${fieldLabel(d.k, data.ciTypes)} goes back to “${d.expected}”.`}
                              confirmLabel="Revert"
                              onConfirm={() =>
                                d.event &&
                                void runAction(
                                  () =>
                                    resolveDrift(
                                      d.event as NonNullable<typeof d.event>,
                                      "Reverted",
                                    ),
                                  "Reverted to baseline",
                                  fieldLabel(d.k, data.ciTypes),
                                )
                              }
                            >
                              <Undo2 />
                              Revert
                            </ConfirmButton>
                          </span>
                        ) : d.same ? (
                          <span className="text-xs text-muted-foreground">Match</span>
                        ) : (
                          <span className="text-xs text-warn">Differs</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : (
          <div className="lg:col-span-2">
            <EmptyState
              title="No baselines yet"
              text="Capture one to start watching a CI for drift."
            />
          </div>
        )}
      </div>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Capture baseline</DialogTitle>
            <DialogDescription>
              Saves the current attributes of a CI as the approved configuration.
            </DialogDescription>
          </DialogHeader>
          <CiPicker value={pick} onChange={setPick} />
          <DialogFooter>
            <Button disabled={!pick.length} onClick={create}>
              Capture
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const BaselinesView = () => (
  <Resource keys={KEYS}>{(data) => <Baselines data={data} />}</Resource>
);
