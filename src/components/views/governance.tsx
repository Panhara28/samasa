"use client";
import { canUseTenant } from "@/lib/tenancy";
import { differenceInHours } from "date-fns";
import { Plus, Save } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  CiLink,
  FormRow,
  Meter,
  SimpleSelect,
  Stat,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { Resource } from "@/components/cmdb/states";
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
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import {
  auditSlotsApi,
  newId,
  nowIso,
  objectivesApi,
  policiesApi,
  trainingApi,
  updateCi,
} from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditSlot, Database, PolicyDoc } from "@/types";

const KEYS = [
  "cis",
  "objectives",
  "policies",
  "auditSlots",
  "training",
  "changes",
  "audit",
  "users",
] as const;
const REQ = (id: string) => (
  <span className="ml-2 font-mono text-[10px] font-normal text-muted-foreground">{id}</span>
);
function Policy({ p, edit, userId }: { p: PolicyDoc; edit: boolean; userId: string }) {
  const [body, setBody] = useState(p.body);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{p.title}</CardTitle>
        <CardDescription>
          Updated {fmtDate(p.updatedAt)} by <UserName id={p.updatedBy} />
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Textarea
          aria-label={p.title}
          readOnly={!edit}
          rows={7}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        {edit && (
          <Button
            variant="outline"
            className="w-fit"
            disabled={body === p.body}
            onClick={() =>
              void runAction(
                () => policiesApi.update(p.id, { body, updatedAt: nowIso(), updatedBy: userId }),
                "Policy saved",
                p.title,
              )
            }
          >
            <Save />
            Save
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
function Governance({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { can, canCi, user } = usePermissions();
  const edit = can("governance");
  const [goal, setGoal] = useState("");
  const live = data.cis.filter((c) => c.status !== "Retired");
  const unowned = live.filter((c) => !c.ownerId);
  const coverage = live.length
    ? Math.round(((live.length - unowned.length) / live.length) * 100)
    : 0;
  const done = data.objectives.filter((o) => o.done).length;
  // H4: an implemented change counts as compliant when one of its CIs was updated within 48 hours of the planned end.
  const implemented = data.changes.filter((c) => c.state === "Implemented");
  const onTime = implemented.map((c) => ({
    c,
    ok: data.audit.some(
      (a) =>
        a.subject === "ci" &&
        c.ciIds.includes(a.subjectId) &&
        Math.abs(differenceInHours(new Date(a.timestamp), new Date(c.plannedEnd))) <= 48,
    ),
  }));
  const compliance = implemented.length
    ? Math.round((onTime.filter((x) => x.ok).length / implemented.length) * 100)
    : 100;
  const trained = data.training.reduce((n, t) => n + t.trained, 0);
  const people = data.training.reduce((n, t) => n + t.total, 0);
  const trainedPct = people ? Math.round((trained / people) * 100) : 0;
  const toneOf = (n: number) => (n >= 90 ? "ok" : n >= 60 ? "warn" : "crit");
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Objectives met" value={`${done} of ${data.objectives.length}`} />
        <Stat
          label="CI ownership"
          value={`${coverage}%`}
          tone={toneOf(coverage)}
          hint="Target is 95%"
        />
        <Stat
          label="Update process compliance"
          value={`${compliance}%`}
          tone={toneOf(compliance)}
          hint="CIs updated within 2 days of a change"
        />
        <Stat
          label="Staff trained"
          value={`${trainedPct}%`}
          tone={toneOf(trainedPct)}
          hint={`${trained} of ${people} people`}
        />
      </div>
      <Tabs
        value={url.get("tab", "objectives")}
        onValueChange={(v) => url.set({ tab: String(v) })}
        className="gap-4"
      >
        <div className="overflow-x-auto [scrollbar-width:none]">
          <TabsList>
            {[
              ["objectives", "Objectives"],
              ["ownership", "Ownership"],
              ["policy", "Policy"],
              ["process", "Update process"],
              ["audits", "Audits"],
              ["training", "Training"],
            ].map(([v, l]) => (
              <TabsTrigger key={v} value={v} className="px-3">
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="objectives">
          <Card>
            <CardHeader>
              <CardTitle>Objectives{REQ("H1 [M]")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul>
                {data.objectives.map((o) => {
                  const late = !o.done && o.due < nowIso();
                  return (
                    <li key={o.id} className="border-b last:border-0">
                      <label className="flex items-center gap-3 py-3">
                        <Checkbox
                          disabled={!edit}
                          checked={o.done}
                          onCheckedChange={(v) =>
                            void runAction(
                              () => objectivesApi.update(o.id, { done: Boolean(v) }),
                              v ? "Objective met" : "Objective reopened",
                              o.title,
                            )
                          }
                        />
                        <span
                          className={cn("flex-1", o.done && "text-muted-foreground line-through")}
                        >
                          {o.title}
                        </span>
                        <span className={cn("text-xs text-muted-foreground", late && "text-crit")}>
                          {late ? "Overdue since" : "Due"} {fmtDate(o.due)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {edit && (
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!goal.trim()) return;
                    void runAction(
                      () =>
                        objectivesApi.create({
                          id: newId("OBJ"),
                          title: goal.trim(),
                          due: new Date(new Date().getTime() + 90 * 864e5).toISOString(),
                          done: false,
                          ownerId: user.id,
                        }),
                      "Objective added",
                    );
                    setGoal("");
                  }}
                >
                  <Input
                    aria-label="New objective"
                    placeholder="New objective, due in 90 days"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                  <Button type="submit" variant="outline" disabled={!goal.trim()}>
                    <Plus />
                    Add
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="ownership">
          <Card>
            <CardHeader>
              <CardTitle>Ownership coverage{REQ("H2 [M]")}</CardTitle>
              <CardDescription>
                {unowned.length} of {live.length} live CIs have no owner.
              </CardDescription>
              {unowned.length > 0 && (
                <CardAction>
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={<Link href="/cis?owner=none" />}
                  >
                    Open in CI Explorer
                  </Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              <Meter label="Ownership coverage" value={coverage} tone={toneOf(coverage)} />
              <ul className="mt-4 max-h-96 overflow-y-auto">
                {unowned.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-4 border-b py-2">
                    <CiLink id={c.id} />
                    <SimpleSelect
                      label={`Owner for ${c.name}`}
                      disabled={!canCi("edit", c)}
                      className="w-44"
                      placeholder="Assign owner"
                      value=""
                      onChange={(v) =>
                        void runAction(
                          () => updateCi(c.id, { ownerId: v }),
                          "Owner assigned",
                          c.name,
                        )
                      }
                      options={data.users
                        .filter((u) => u.active && canUseTenant(u, c.tenantId))
                        .map((u) => ({ value: u.id, label: u.name }))}
                    />
                  </li>
                ))}
                {!unowned.length && <li className="text-ok">Every live CI has an owner.</li>}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="policy" className="grid gap-4 lg:grid-cols-2">
          {data.policies.map((p) => (
            <Policy key={p.id + p.updatedAt} p={p} edit={edit} userId={user.id} />
          ))}
        </TabsContent>
        <TabsContent value="process">
          <Card>
            <CardHeader>
              <CardTitle>Are records updated after a change?{REQ("H4 [M]")}</CardTitle>
              <CardDescription>
                Checks the audit trail for an update within 48 hours of each implemented change.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {onTime.map(({ c, ok }) => (
                <div key={c.id} className="flex items-center gap-4 border-b py-2.5 last:border-0">
                  <Link
                    href={`/changes?id=${c.id}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {c.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">{fmtDate(c.plannedEnd)}</span>
                  <span className={cn("w-28 text-right text-xs", ok ? "text-ok" : "text-warn")}>
                    {ok ? "Updated in time" : "No update found"}
                  </span>
                </div>
              ))}
              {!onTime.length && (
                <p className="text-muted-foreground">No implemented changes yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="audits">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {data.auditSlots.map((a) => (
              <Card key={a.id}>
                <CardHeader>
                  <CardTitle>
                    {a.quarter}
                    {REQ("H5 [S]")}
                  </CardTitle>
                  <CardDescription>{a.scope}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(a.date)}, <UserName id={a.auditorId} />
                  </p>
                  {a.accuracy !== null && (
                    <p>
                      <span className="text-2xl font-semibold">{a.accuracy}%</span>{" "}
                      <span className="text-muted-foreground">accurate</span>
                    </p>
                  )}
                  <FormRow label="Status">
                    {(id) => (
                      <SimpleSelect
                        id={id}
                        disabled={!edit}
                        value={a.status}
                        onChange={(v) =>
                          void runAction(
                            () =>
                              auditSlotsApi.update(a.id, {
                                status: v as AuditSlot["status"],
                                accuracy: v === "Completed" ? (a.accuracy ?? 94) : null,
                              }),
                            "Audit updated",
                            a.quarter,
                          )
                        }
                        options={toOptions(["Planned", "In Progress", "Completed"])}
                      />
                    )}
                  </FormRow>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="training">
          <Card>
            <CardHeader>
              <CardTitle>Training by team{REQ("H6 [S]")}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.training.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b py-3 last:border-0"
                >
                  <div className="w-52">
                    <p className="font-medium">{t.team}</p>
                    <p className="text-xs text-muted-foreground">{t.course}</p>
                  </div>
                  <div className="min-w-32 flex-1">
                    <Meter
                      label={t.team}
                      value={t.trained}
                      max={t.total}
                      tone={toneOf((t.trained / t.total) * 100)}
                    />
                  </div>
                  <span className="w-16 text-right tabular-nums">
                    {t.trained} of {t.total}
                  </span>
                  {edit && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={t.trained >= t.total}
                      onClick={() =>
                        void runAction(
                          () => trainingApi.update(t.id, { trained: t.trained + 1 }),
                          "Training recorded",
                          t.team,
                        )
                      }
                    >
                      <Plus />
                      Record one
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
export const GovernanceView = () => (
  <Resource keys={KEYS}>{(data) => <Governance data={data} />}</Resource>
);
