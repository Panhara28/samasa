"use client";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  ExternalLink,
  Footprints,
  Lightbulb,
  Search,
  Target,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, LoadingState } from "@/components/cmdb/states";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { useStartTour } from "@/hooks/use-start-tour";
import { useUrlState } from "@/hooks/use-url-state";
import { GUIDES, GUIDE_GROUPS, GUIDE_MAP, type Guide, type GuideKey } from "@/lib/guide";
import shots from "@/lib/guide-shots.json";
import { PAGES, type PageMeta } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";

interface Shot {
  w: number;
  h: number;
  marks: { n: number; x: number; y: number }[];
}
const SHOTS: Partial<Record<string, Shot>> = shots;
const num =
  "grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums";

function Article({ g }: { g: Guide }) {
  const url = useUrlState();
  const startTour = useStartTour();
  const { can, role } = usePermissions();
  const done = useSession((s) => s.toursDone).includes(g.key);
  const meta: PageMeta | undefined =
    g.key === "basics" || g.key === "ciDetail" ? undefined : PAGES[g.key];
  const allowed = !meta?.cap || can(meta.cap);
  const i = GUIDES.indexOf(g);
  const prev = GUIDES[i - 1];
  const next = GUIDES[i + 1];
  const shot = SHOTS[g.key];
  const open = (key: GuideKey) => {
    url.set({ m: key });
    window.scrollTo({ top: 0 });
  };
  return (
    <article className="flex min-w-0 flex-col gap-4">
      <div className="glass flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-muted/50">
            <Icon name={g.icon} className="size-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">{g.group}</p>
            <h2 className="text-xl font-semibold tracking-tight">{g.title}</h2>
          </div>
          {done && (
            <span className="ml-auto flex items-center gap-1 text-xs text-ok">
              <CircleCheck className="size-3.5" />
              Tour finished
            </span>
          )}
        </div>
        <p className="max-w-prose leading-relaxed">{g.summary}</p>
        <p className="flex max-w-prose gap-2 text-sm text-muted-foreground">
          <Users className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="text-foreground">Who can use it: </span>
            {g.who}
          </span>
        </p>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button disabled={!allowed} onClick={() => startTour(g.key)}>
            <Footprints />
            Show me on the page
          </Button>
          {allowed && (
            <Button variant="outline" nativeButton={false} render={<Link href={g.href} />}>
              <ExternalLink />
              Open page
            </Button>
          )}
        </div>
        {!allowed && (
          <p className="text-sm text-warn">
            Your role, {role.name}, cannot open this page. You can still read about it here.
          </p>
        )}
      </div>
      {shot && (
        <figure className="glass p-2">
          <div className="relative overflow-hidden rounded-xl border">
            <Image
              src={`/guide/${g.key}.webp`}
              alt={`Screenshot of ${g.title}`}
              width={shot.w}
              height={shot.h}
              className="h-auto w-full"
              priority
            />
            {shot.marks.map((m) => (
              <span
                key={m.n}
                aria-hidden
                className={cn(
                  num,
                  "absolute -translate-x-1/2 -translate-y-1/2 shadow-lg ring-2 ring-white/80 max-sm:size-4 max-sm:text-[9px]",
                )}
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
              >
                {m.n}
              </span>
            ))}
          </div>
          <figcaption className="px-2 pt-2 pb-1 text-xs text-muted-foreground">
            Numbers match the steps below. Steps about another tab or panel have no number on the
            picture.
          </figcaption>
        </figure>
      )}
      {g.terms && (
        <Card>
          <CardHeader>
            <CardTitle>Words to know</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {g.terms.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-medium">{k}</dt>
                  <dd className="text-muted-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Step by step</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-4">
            {g.steps.map((x, n) => (
              <li key={x.title} className="flex gap-3">
                <span className={num}>{n + 1}</span>
                <div className="max-w-prose">
                  <h3 className="leading-6 font-medium">{x.title}</h3>
                  <p className="leading-relaxed text-muted-foreground">{x.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-4" />
              Try it yourself
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 font-medium">{g.practice.goal}</p>
            <ol className="list-outside list-decimal pl-5 space-y-1.5 text-muted-foreground">
              {g.practice.steps.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lightbulb className="size-4" />
              Good to know
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-outside list-disc pl-5 space-y-1.5 text-muted-foreground">
              {g.tips.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <nav
        aria-label="More tutorials"
        className="flex flex-wrap justify-between gap-2 print:hidden"
      >
        {prev ? (
          <Button variant="outline" onClick={() => open(prev.key)}>
            <ArrowLeft />
            {prev.title}
          </Button>
        ) : (
          <span />
        )}
        {next && (
          <Button variant="outline" onClick={() => open(next.key)}>
            {next.title}
            <ArrowRight />
          </Button>
        )}
      </nav>
    </article>
  );
}

export function GuideView() {
  const url = useUrlState();
  const ready = useSession((s) => s.ready);
  const done = useSession((s) => s.toursDone);
  const startTour = useStartTour();
  const [q, setQ] = useState("");
  if (!ready) return <LoadingState variant="cards" />;
  const key = url.get("m", "basics");
  // Only the guides themselves: a link like ?m=constructor falls back to the first guide.
  const g = Object.hasOwn(GUIDE_MAP, key) ? GUIDE_MAP[key as GuideKey] : GUIDES[0];
  const term = q.trim().toLowerCase();
  const hits = GUIDES.filter(
    (x) =>
      !term ||
      [
        x.title,
        x.summary,
        ...(x.terms ?? []).flat(),
        ...x.steps.flatMap((y) => [y.title, y.text]),
        ...x.practice.steps,
        ...x.tips,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const finished = GUIDES.filter((x) => done.includes(x.key)).length;
  return (
    <>
      <PageActions>
        <Button variant="outline" nativeButton={false} render={<Link href="/setup" />}>
          New here? First setup
        </Button>
        <span className="text-sm text-muted-foreground">
          {finished} of {GUIDES.length} tours finished
        </span>
        <Button
          onClick={() => startTour((GUIDES.find((x) => !done.includes(x.key)) ?? GUIDES[0]).key)}
        >
          <Footprints />
          {finished ? "Continue the tour" : "Start the full tour"}
        </Button>
      </PageActions>
      <div className="grid gap-4 lg:grid-cols-[17rem_1fr] lg:items-start">
        <nav
          aria-label="Tutorials"
          className="glass flex flex-col gap-2 p-2 max-lg:max-h-72 max-lg:overflow-y-auto lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto print:hidden"
        >
          <div className="relative">
            <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search tutorials"
              placeholder="Search tutorials…"
              className="pl-8"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {GUIDE_GROUPS.map((group) => {
            const list = hits.filter((x) => x.group === group);
            return (
              list.length > 0 && (
                <div key={group}>
                  <p className="px-2 py-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    {group}
                  </p>
                  {list.map((x) => (
                    <button
                      key={x.key}
                      type="button"
                      aria-current={x.key === g.key ? "page" : undefined}
                      onClick={() => {
                        url.set({ m: x.key });
                        window.scrollTo({ top: 0 });
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:outline-2",
                        x.key === g.key && "border-border bg-muted",
                      )}
                    >
                      <Icon name={x.icon} className="size-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">{x.title}</span>
                      {done.includes(x.key) && (
                        <CircleCheck aria-label="Finished" className="size-3.5 text-ok" />
                      )}
                    </button>
                  ))}
                </div>
              )
            );
          })}
          {!hits.length && (
            <EmptyState title="No tutorial mentions that" text="Try a shorter word." />
          )}
        </nav>
        <Article key={g.key} g={g} />
      </div>
    </>
  );
}
