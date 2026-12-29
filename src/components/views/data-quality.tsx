"use client";
import { canUseTenant } from "@/lib/tenancy";
import { Pencil, RefreshCw } from "lucide-react";
import { useMemo } from "react";
import { CiLink, Meter, SimpleSelect, Stat, UserName } from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { nowIso, updateCi, updateCis } from "@/lib/api";
import { isStale, missingFields, qualityScore } from "@/lib/domain";
import { fmtAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import type { CI, Database } from "@/types";

const KEYS = ["cis", "ciTypes", "users"] as const;
function Quality({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const issue = url.get("issue", "all");
  const setUi = useUi((s) => s.set);
  const { canCi, canAny } = usePermissions();
  const types = useMemo(() => new Map(data.ciTypes.map((t) => [t.id, t])), [data.ciTypes]);
  const live = useMemo(() => data.cis.filter((c) => c.status !== "Retired"), [data.cis]);
  const score = qualityScore(live);
  const bad = useMemo(() => live.filter((c) => c.completenessScore < 100 || isStale(c)), [live]);
  const rows = useMemo(
    () =>
      bad.filter((c) =>
        issue === "stale"
          ? isStale(c)
          : issue === "owner"
            ? !c.ownerId
            : issue === "incomplete"
              ? c.completenessScore < 100
              : true,
      ),
    [bad, issue],
  );
  const top = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of live)
      for (const f of missingFields(c, types.get(c.typeId))) m.set(f, (m.get(f) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [live, types]);
  const byType = data.ciTypes
    .map((t) => ({ t, list: live.filter((c) => c.typeId === t.id) }))
    .filter((x) => x.list.length)
    .map(({ t, list }) => ({ name: t.name, s: qualityScore(list) }))
    .sort((a, b) => a.s - b.s);
  const columns: Column<CI>[] = [
    { id: "name", header: "CI", value: (c) => c.name, cell: (c) => <CiLink id={c.id} /> },
    { id: "type", header: "Type", value: (c) => types.get(c.typeId)?.name ?? "" },
    {
      id: "score",
      header: "Completeness",
      value: (c) => c.completenessScore,
      cell: (c) => (
        <span className="flex w-28 items-center gap-2">
          <Meter
            label="Completeness"
            value={c.completenessScore}
            tone={c.completenessScore >= 90 ? "ok" : "warn"}
          />
          <span className="text-xs tabular-nums">{c.completenessScore}%</span>
        </span>
      ),
    },
    {
      id: "missing",
      header: "Missing",
      value: (c) => missingFields(c, types.get(c.typeId)).join(", ") || "Nothing",
    },
    {
      id: "seen",
      header: "Last seen",
      value: (c) => c.lastSeen,
      cell: (c) => <span className={cn(isStale(c) && "text-warn")}>{fmtAgo(c.lastSeen)}</span>,
    },
    {
      id: "fix",
      header: "Fix",
      value: () => "",
      cell: (c) =>
        !canCi("edit", c) ? (
          <span className="text-xs text-muted-foreground">
            Owner: <UserName id={c.ownerId} />
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            {!c.ownerId && (
              <SimpleSelect
                label="Assign owner"
                placeholder="Assign owner"
                className="h-7! w-32 text-xs"
                value=""
                onChange={(v) =>
                  void runAction(() => updateCi(c.id, { ownerId: v }), "Owner assigned", c.name)
                }
                options={data.users
                  .filter((u) => u.active && canUseTenant(u, c.tenantId))
                  .map((u) => ({ value: u.id, label: u.name }))}
              />
            )}
            {isStale(c) && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void runAction(
                    () => updateCi(c.id, { lastSeen: nowIso() }),
                    "Marked as verified",
                    c.name,
                  )
                }
              >
                <RefreshCw />
                Verify
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setUi({ ciForm: c.id })}>
              <Pencil />
              Edit
            </Button>
          </span>
        ),
    },
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Data quality score"
          value={`${score} / 100`}
          tone={score >= 90 ? "ok" : "warn"}
          hint="Target is 90"
        />
        <Stat
          label="Incomplete"
          value={bad.filter((c) => c.completenessScore < 100).length}
          hint={`of ${live.length} live CIs`}
        />
        <Stat label="Stale" value={bad.filter(isStale).length} hint="Not seen for over 30 days" />
        <Stat label="Without an owner" value={bad.filter((c) => !c.ownerId).length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Most often missing</CardTitle>
          </CardHeader>
          <CardContent>
            {top.map(([f, n]) => (
              <div key={f} className="flex items-center gap-4 py-1.5">
                <span className="w-36 truncate">{f}</span>
                <Meter label={f} value={n} max={top[0][1]} />
                <span className="w-8 text-right tabular-nums">{n}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Score by type</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-x-8 sm:grid-cols-2">
            {byType.map((x) => (
              <div key={x.name} className="flex items-center gap-3 py-1">
                <span className="w-32 shrink-0 truncate text-xs">{x.name}</span>
                <Meter
                  label={x.name}
                  value={x.s}
                  tone={x.s >= 90 ? "ok" : x.s >= 75 ? "warn" : "crit"}
                />
                <span className="w-7 text-right text-xs tabular-nums">{x.s}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        initialSort={{ id: "score", desc: false }}
        toolbar={
          <div role="group" aria-label="Issue" className="flex flex-wrap gap-1">
            {[
              ["all", "All issues"],
              ["incomplete", "Incomplete"],
              ["stale", "Stale"],
              ["owner", "No owner"],
            ].map(([v, l]) => (
              <Button
                key={v}
                size="sm"
                variant={issue === v ? "secondary" : "ghost"}
                aria-pressed={issue === v}
                className="rounded-full"
                onClick={() => url.set({ issue: v === "all" ? null : v })}
              >
                {l}
              </Button>
            ))}
          </div>
        }
        bulkActions={
          canAny("edit")
            ? (sel, clear) => (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void runAction(
                      () =>
                        updateCis(
                          sel.filter((c) => canCi("edit", c)).map((c) => c.id),
                          { lastSeen: nowIso() },
                        ),
                      "Marked as verified",
                    ).then((ok) => ok && clear())
                  }
                >
                  <RefreshCw />
                  Mark as verified
                </Button>
              )
            : undefined
        }
        empty={
          <EmptyState
            title="Nothing to fix"
            text="Every record in this list is complete and current."
          />
        }
      />
    </>
  );
}
export const DataQualityView = () => (
  <Resource keys={KEYS}>{(data) => <Quality data={data} />}</Resource>
);
