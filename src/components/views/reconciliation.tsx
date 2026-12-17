"use client";
import { ArrowDown, ArrowUp, GitMerge } from "lucide-react";
import { useState } from "react";
import { CiLink } from "@/components/cmdb/controls";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { ignoreConflict, mergeConflict, precedenceApi } from "@/lib/api";
import { fmtAgo, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database, PrecedenceRule, ReconciliationConflict } from "@/types";

const KEYS = ["conflicts", "precedence", "cis"] as const;
type Side = "left" | "right";

function Resolver({ c, rules }: { c: ReconciliationConflict; rules: PrecedenceRule[] }) {
  const rank = (s: string) => {
    const i = rules.findIndex((r) => r.source === s);
    return i < 0 ? 99 : i;
  };
  const winner: Side = rank(c.leftSource) <= rank(c.rightSource) ? "left" : "right";
  const all = (side: Side) =>
    Object.fromEntries(c.fields.map((f) => [f.field, side])) as Record<string, Side>;
  const [picks, setPicks] = useState(() => all(winner));
  const open = c.status === "Open";
  const [a, b] = [picks, c.fields];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <CiLink id={c.ciId} />
          <StatusBadge value={c.status} />
        </CardTitle>
        <CardDescription>
          {c.confidence}% match between two sources. Pick the value to keep for each field.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-[7rem_1fr_1fr]">
          <span className="hidden sm:block" />
          {(["left", "right"] as const).map((s) => (
            <div key={s} className="flex flex-wrap items-center justify-between gap-1 pb-1">
              <span className="text-sm font-medium">
                {s === "left" ? `${c.leftSource} (current)` : c.rightSource}
              </span>
              <Button size="xs" variant="ghost" disabled={!open} onClick={() => setPicks(all(s))}>
                Keep all
              </Button>
            </div>
          ))}
          {b.map((f) => (
            <div
              key={f.field}
              role="radiogroup"
              aria-label={humanize(f.field)}
              className="contents"
            >
              <span className="col-span-2 self-center pt-2 text-sm text-muted-foreground sm:col-span-1 sm:pt-0">
                {humanize(f.field)}
              </span>
              {(["left", "right"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={a[f.field] === s}
                  disabled={!open}
                  onClick={() => setPicks({ ...picks, [f.field]: s })}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2.5 text-left font-mono break-all focus-visible:outline-2 disabled:opacity-60",
                    a[f.field] === s
                      ? "border-primary bg-primary/15"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "size-3 shrink-0 rounded-full border-2",
                      a[f.field] === s ? "border-primary bg-primary" : "border-muted-foreground/50",
                    )}
                  />
                  {f[s]}
                </button>
              ))}
            </div>
          ))}
        </div>
        {open && (
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() =>
                void runAction(
                  () => ignoreConflict(c.id),
                  "Conflict ignored",
                  "Both records stay as they are.",
                )
              }
            >
              Ignore
            </Button>
            <Button
              onClick={() =>
                void runAction(
                  () => mergeConflict(c, picks),
                  "Records merged",
                  "Changes are in the audit trail.",
                )
              }
            >
              <GitMerge />
              Merge
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
function Reconcile({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const open = data.conflicts.filter((c) => c.status === "Open");
  const c = data.conflicts.find((x) => x.id === url.get("id")) ?? open[0];
  const move = (i: number, d: number) => {
    const next = [...data.precedence];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    void runAction(() => precedenceApi.replaceAll(next), "Source order updated");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>
              Conflicts <span className="text-muted-foreground">{open.length} open</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex max-h-96 flex-col gap-1 overflow-y-auto">
            {data.conflicts.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-current={x.id === c?.id}
                onClick={() => url.set({ id: x.id })}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border border-transparent p-2 text-left hover:bg-muted focus-visible:outline-2",
                  x.id === c?.id && "border-border bg-muted",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {data.cis.find((y) => y.id === x.ciId)?.name ?? x.ciId}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {x.leftSource} / {x.rightSource}, {fmtAgo(x.detectedAt)}
                  </span>
                </span>
                <StatusBadge value={x.status} />
              </button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Source precedence</CardTitle>
            <CardDescription>The higher source wins by default.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol>
              {data.precedence.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 border-b py-1.5 last:border-0">
                  <span className="w-4 text-muted-foreground tabular-nums">{i + 1}</span>
                  {p.source}
                  <span className="ml-auto flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${p.source} up`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${p.source} down`}
                      disabled={i === data.precedence.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
      <div className="lg:col-span-2">
        {c ? (
          <Resolver
            key={c.id + data.precedence.map((p) => p.source).join()}
            c={c}
            rules={data.precedence}
          />
        ) : (
          <EmptyState
            title="All sources agree"
            text="New conflicts appear here after a scan or import."
          />
        )}
      </div>
    </div>
  );
}
export const ReconciliationView = () => (
  <Resource keys={KEYS}>{(data) => <Reconcile data={data} />}</Resource>
);
