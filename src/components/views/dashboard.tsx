"use client";
import {
  differenceInYears,
  eachDayOfInterval,
  eachMonthOfInterval,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Radar,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { Icon } from "@/components/icon";
import { CiLink, FacetFilter, Stat } from "@/components/cmdb/controls";
import { SceneArt } from "@/components/cmdb/scene-art";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { STATUS_COLOR, StatusBadge } from "@/components/cmdb/status";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { SUBJECT_ICON, subjectHref } from "@/lib/audit";
import { isStale, qualityScore, fieldLabel } from "@/lib/domain";
import { daysUntil, fmtAgo, fmtNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  CI_STATUSES,
  ENVIRONMENTS,
  type AuditEvent,
  type BusinessService,
  type Database,
  type CIType,
} from "@/types";

const KEYS = [
  "cis",
  "ciTypes",
  "incidents",
  "changes",
  "licenses",
  "audit",
  "services",
  "users",
] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const isOpen = (s: string) => s !== "Resolved" && s !== "Closed";
const wrap = (i: number, n: number) => ((i % n) + n) % n;

function Hero({ services }: { services: BusinessService[] }) {
  const [index, setIndex] = useState(0);
  const s = services[wrap(index, Math.max(1, services.length))];
  if (!s)
    return (
      <div className="lg:col-span-2">
        <EmptyState
          title="No business services yet"
          text="Create one in the Service Catalog and it will appear here."
        />
      </div>
    );
  const arrow =
    "absolute top-1/4 z-10 grid size-9 -translate-y-1/2 sm:top-1/2 place-items-center rounded-xl border border-white/20 bg-black/55 text-white backdrop-blur hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white";
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Business services"
      className="relative min-h-72 overflow-hidden rounded-[1.125rem] border text-white lg:col-span-2 lg:min-h-[21.5rem]"
    >
      <SceneArt variant={s.art} className="absolute inset-0 size-full" />
      <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/25 to-transparent" />
      {services.length > 1 && (
        <button
          type="button"
          aria-label="Previous service"
          className={cn(arrow, "left-4")}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft className="size-4" />
        </button>
      )}
      {services.length > 1 && (
        <button
          type="button"
          aria-label="Next service"
          className={cn(arrow, "right-4")}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight className="size-4" />
        </button>
      )}
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5 sm:p-6">
        <div aria-live="polite">
          <p className="text-xs tracking-wide text-white/80">
            {s.criticality} service · {s.uptime}% uptime
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            <Link
              href={`/service-map?service=${s.id}`}
              className="hover:underline focus-visible:outline-2"
            >
              {s.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-white/80">
            {s.description ? `${s.description}, backed` : "Backed"} by {s.supportingCiIds.length}{" "}
            supporting {s.supportingCiIds.length === 1 ? "CI" : "CIs"}
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-3 py-2">
          {services.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-label={`Show ${x.name}`}
              aria-current={x.id === s.id}
              onClick={() => setIndex(i)}
              className={cn(
                "h-1.5 rounded-full transition-all focus-visible:outline-2",
                x.id === s.id ? "w-4 bg-white" : "w-1.5 bg-white/45",
              )}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/** The iridescent card from the reference, carrying the data quality score. */
function QualityCard({ cis }: { cis: Data["cis"] }) {
  const t = useT();
  const score = qualityScore(cis);
  const owned = cis.length
    ? Math.round((cis.filter((c) => c.ownerId).length / cis.length) * 100)
    : 0;
  return (
    <Link
      href="/data-quality"
      className="relative flex min-h-44 flex-1 flex-col justify-between overflow-hidden rounded-[1.125rem] border p-5 text-neutral-950 focus-visible:outline-2"
      style={{
        background:
          "radial-gradient(60% 90% at 78% 38%, #d9f5cf 0%, transparent 60%), radial-gradient(50% 80% at 95% 80%, #c3b4fb 0%, transparent 65%), radial-gradient(60% 70% at 15% 95%, #d7e3fb 0%, transparent 70%), linear-gradient(120deg, #f7f5fb, #ece4fb 55%, #f5f1fb)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold">{t("Data quality score")}</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
          <Icon name="badge-check" className="size-3" />
          {score >= 90 ? "On target" : "Target 90"}
        </span>
      </div>
      <p className="text-4xl font-semibold tracking-tight">
        {score}
        <span className="text-lg font-medium text-neutral-700"> / 100</span>
      </p>
      <dl className="flex gap-8 text-sm">
        {[
          ["Owned", `${owned}%`],
          ["Stale", fmtNumber(cis.filter(isStale).length)],
          ["Complete", fmtNumber(cis.filter((c) => c.completenessScore === 100).length)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-neutral-700">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}

function WeekCard({ incidents }: { incidents: Data["incidents"] }) {
  const { days, total, previous } = useMemo(() => {
    const now = new Date();
    const list = eachDayOfInterval({ start: subDays(now, 6), end: now }).map((d) => ({
      d,
      n: incidents.filter((i) => isSameDay(new Date(i.createdAt), d)).length,
    }));
    const prev = incidents.filter((i) => {
      const age = (now.getTime() - new Date(i.createdAt).getTime()) / 864e5;
      return age >= 7 && age < 14;
    }).length;
    return { days: list, total: list.reduce((n, x) => n + x.n, 0), previous: prev };
  }, [incidents]);
  const max = Math.max(1, ...days.map((d) => d.n));
  const up = total > previous;
  return (
    <Link
      href="/incidents"
      className="glass flex min-h-36 flex-1 items-end justify-between gap-4 p-5 focus-visible:outline-2"
    >
      <div>
        <span className="grid size-8 place-items-center rounded-lg border bg-muted">
          <CircleAlert className="size-4" />
        </span>
        <p className="mt-3 text-xs text-muted-foreground">Incidents this week</p>
        <p className="text-2xl font-semibold tracking-tight">{total}</p>
        <p
          className={cn(
            "mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
            up ? "border-warn/30 bg-warn/10 text-warn" : "border-ok/30 bg-ok/10 text-ok",
          )}
        >
          {up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
          {previous} last week
        </p>
      </div>
      <div className="flex h-28 items-end gap-2">
        {days.map(({ d, n }, i) => (
          <div
            key={d.toISOString()}
            title={`${format(d, "EEEE")}: ${n}`}
            className="flex h-full flex-col items-center justify-end gap-1.5"
          >
            <span className="sr-only">
              {format(d, "EEEE")}: {n}
            </span>
            <div
              className={cn(
                "w-4 rounded-t-[4px]",
                i === 6 ? "bg-(--series-strong)" : "bg-muted-foreground/35",
              )}
              style={{ height: `${Math.max(5, (n / max) * 80)}%` }}
            />
            <span aria-hidden className="text-[10px] text-muted-foreground">
              {format(d, "EEEEE")}
            </span>
          </div>
        ))}
      </div>
    </Link>
  );
}

function TrendChart({ incidents }: { incidents: Data["incidents"] }) {
  const t = useT();
  const data = useMemo(() => {
    const now = new Date();
    return eachMonthOfInterval({ start: startOfMonth(subMonths(now, 7)), end: now }).map((m) => ({
      month: format(m, "MMM"),
      opened: incidents.filter((i) => isSameMonth(new Date(i.createdAt), m)).length,
      resolved: incidents.filter((i) => i.resolvedAt && isSameMonth(new Date(i.resolvedAt), m))
        .length,
    }));
  }, [incidents]);
  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardDescription>{t("Incident trend")}</CardDescription>
        <CardTitle className="text-2xl font-semibold tracking-tight">
          {incidents.length}{" "}
          <span className="text-sm font-normal text-muted-foreground">tickets in 8 months</span>
        </CardTitle>
        <CardAction className="flex gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-(--series-strong)" />
            Opened
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-(--series-soft)" />
            Resolved
          </span>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer
          className="h-56 w-full"
          config={{
            opened: { label: "Opened", color: "var(--series-strong)" },
            resolved: { label: "Resolved", color: "var(--series-soft)" },
          }}
        >
          <AreaChart data={data} margin={{ left: -24, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.5} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Area
              dataKey="opened"
              type="monotone"
              stroke="var(--color-opened)"
              strokeWidth={2}
              fill="var(--color-opened)"
              fillOpacity={0.06}
              activeDot={{ r: 4 }}
            />
            <Area
              dataKey="resolved"
              type="monotone"
              stroke="var(--color-resolved)"
              strokeWidth={2}
              fill="var(--color-resolved)"
              fillOpacity={0.08}
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

export const describeEvent = (e: AuditEvent, types: CIType[]) =>
  e.action === "update"
    ? `${e.field ? fieldLabel(e.field, types) : "Record"}: ${e.oldValue} → ${e.newValue}`
    : e.action === "relate"
      ? e.newValue
        ? `Linked to ${e.newValue}`
        : `Unlinked from ${e.oldValue}`
      : e.action === "create"
        ? "Record created"
        : "Record deleted";

function ActivityCard({
  audit,
  users,
  types,
  cis,
}: {
  audit: Data["audit"];
  users: Data["users"];
  types: Data["ciTypes"];
  cis: Data["cis"];
}) {
  const t = useT();
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>{t("Recent activity")}</CardTitle>
        <CardAction>
          <Link href="/audit" className="text-xs text-(--link) hover:underline">
            {t("View all")}
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col">
          {audit.slice(0, 5).map((e) => (
            <li key={e.id}>
              <Link
                href={
                  e.subject === "ci" && e.action !== "delete"
                    ? `/cis/${e.subjectId}?tab=history`
                    : (subjectHref(e) ?? "/audit")
                }
                className="flex items-center gap-3 rounded-lg py-2.5 hover:bg-muted/50 focus-visible:outline-2"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted/50">
                  <Icon
                    name={
                      e.subject === "ci"
                        ? (types.find((x) => x.id === cis.find((c) => c.id === e.subjectId)?.typeId)
                            ?.icon ?? "box")
                        : SUBJECT_ICON[e.subject]
                    }
                    className="size-4"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.subjectName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {users.find((u) => u.id === e.userId)?.name} · {describeEvent(e, types)}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {fmtAgo(e.timestamp).replace("about ", "")}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function ServiceRow({
  services,
  cis,
  incidents,
}: {
  services: BusinessService[];
  cis: Data["cis"];
  incidents: Data["incidents"];
}) {
  const t = useT();
  const [start, setStart] = useState(0);
  const n = services.length;
  const shown = Array.from({ length: Math.min(4, n) }, (_, i) => services[wrap(start + i, n)]);
  return (
    <section>
      <div className="mb-3 flex items-end justify-between px-1">
        <div>
          <h2 className="font-medium">{t("Business services")}</h2>
          <p className="text-xs text-muted-foreground">What the estate exists to run</p>
        </div>
        {n > 4 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous services"
              onClick={() => setStart(start - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next services"
              onClick={() => setStart(start + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((s) => {
          const support = cis.filter((c) => s.supportingCiIds.includes(c.id));
          const open = incidents.filter(
            (i) => isOpen(i.status) && i.ciIds.some((id) => s.supportingCiIds.includes(id)),
          ).length;
          const health = support.some((c) => c.health === "critical")
            ? "critical"
            : support.some((c) => c.health === "warning")
              ? "warning"
              : "ok";
          return (
            <article key={s.id} className="glass p-1.5">
              <div className="relative h-32 overflow-hidden rounded-[0.85rem]">
                <SceneArt variant={s.art} className="size-full" />
              </div>
              <div className="p-2.5">
                <h3 className="truncate font-medium">{s.name}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {s.supportingCiIds.length} applications · {open} open incidents
                </p>
                <div className="mt-4 flex items-center justify-between">
                  <StatusBadge value={health} />
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={<Link href={`/service-map?service=${s.id}`} />}
                  >
                    Open map
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function HBar({
  title,
  data,
  href,
}: {
  title: string;
  data: { name: string; n: number }[];
  href?: string;
}) {
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(title)}</CardTitle>
        {href && (
          <CardAction>
            <Link href={href} className="text-xs text-(--link) hover:underline">
              {t("View all")}
            </Link>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <ChartContainer
          className="w-full"
          style={{ height: data.length * 25 + 12, aspectRatio: "auto" }}
          config={{ n: { label: "CIs", color: "var(--chart-1)" } }}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{ right: 34, left: 4 }}
            barCategoryGap={5}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={132}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
            <ChartTooltip
              cursor={{ fillOpacity: 0.15 }}
              content={<ChartTooltipContent hideIndicator />}
            />
            <Bar dataKey="n" fill="var(--color-n)" radius={[0, 4, 4, 0]} maxBarSize={14}>
              <LabelList dataKey="n" position="right" className="fill-foreground" fontSize={11} />
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

function Dashboard({ data }: { data: Data }) {
  const t = useT();
  const url = useUrlState();
  const { can, canType } = usePermissions();
  const env = url.get("env", "All");
  const typeFilter = url.list("type");
  const typeKey = typeFilter.join(",");
  const { cis, incidents } = useMemo(() => {
    const wanted = typeKey ? typeKey.split(",") : [];
    const list = data.cis.filter(
      (c) =>
        canType("view", c.typeId) &&
        (env === "All" || c.environment === env) &&
        (!wanted.length || wanted.includes(c.typeId)),
    );
    const ids = new Set(list.map((c) => c.id));
    return {
      cis: list,
      incidents: data.incidents.filter((i) => i.ciIds.some((id) => ids.has(id))),
    };
  }, [data, env, typeKey, canType]);

  const byStatus = CI_STATUSES.map((s) => ({
    name: s,
    n: cis.filter((c) => c.status === s).length,
  }));
  const count = (s: string) => byStatus.find((x) => x.name === s)?.n ?? 0;
  const byType = data.ciTypes
    .map((x) => ({ name: x.name, n: cis.filter((c) => c.typeId === x.id).length }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n);
  const ages = ["Under 1 yr", "1–2 yrs", "2–3 yrs", "3–4 yrs", "4–5 yrs", "Over 5 yrs"].map(
    (name, i) => ({
      name,
      n: cis.filter(
        (c) =>
          c.purchaseDate &&
          Math.min(5, differenceInYears(new Date(), new Date(c.purchaseDate))) === i,
      ).length,
    }),
  );
  const expiring = (d: number) =>
    data.licenses.filter((l) => {
      const x = daysUntil(l.expiry);
      return x >= 0 && x <= d;
    }).length;
  const top = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of incidents) for (const id of i.ciIds) m.set(id, (m.get(id) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [incidents]);
  const openCount = incidents.filter((i) => isOpen(i.status)).length;
  const pending = data.changes.filter((c) => c.state === "Pending").length;
  const pct = (n: number) => `${cis.length ? Math.round((n / cis.length) * 100) : 0}% of estate`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Environment" className="glass flex gap-0.5 rounded-full! p-1">
          {["All", ...ENVIRONMENTS].map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={env === e}
              onClick={() => url.set({ env: e === "All" ? null : e })}
              className={cn(
                "rounded-full border border-transparent px-3.5 py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2",
                env === e && "border-border bg-muted font-medium text-foreground",
              )}
            >
              {e === "All" ? "All environments" : e}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {(typeFilter.length > 0 || env !== "All") && (
            <Button variant="ghost" size="sm" onClick={() => url.set({ env: null, type: null })}>
              <SlidersHorizontal />
              Reset
            </Button>
          )}
          <FacetFilter
            label="Filter"
            selected={typeFilter}
            onChange={(v) => url.set({ type: v.join(",") })}
            options={data.ciTypes.map((x) => ({
              value: x.id,
              label: x.name,
              count: data.cis.filter((c) => c.typeId === x.id).length,
            }))}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Hero services={data.services} />
        <div className="flex flex-col gap-4 sm:flex-row lg:flex-col">
          <QualityCard cis={cis} />
          <WeekCard incidents={incidents} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label="Total CIs"
          value={fmtNumber(cis.length)}
          hint={`${byType.length} types`}
          icon="boxes"
          href="/cis"
        />
        <Stat
          label="Active"
          value={fmtNumber(count("Active"))}
          hint={pct(count("Active"))}
          icon="activity"
          href="/cis?status=Active"
        />
        <Stat
          label="In maintenance"
          value={fmtNumber(count("In Maintenance"))}
          hint={pct(count("In Maintenance"))}
          icon="refresh-cw"
          href="/cis?status=In+Maintenance"
        />
        <Stat
          label="Retired"
          value={fmtNumber(count("Retired"))}
          hint={pct(count("Retired"))}
          icon="box"
          href="/cis?status=Retired"
        />
        <Stat
          label="Open incidents"
          value={openCount}
          hint={`${incidents.filter((i) => isOpen(i.status) && i.priority === "Critical").length} critical`}
          icon="siren"
          href="/incidents?status=New,In+Progress,On+Hold"
        />
        <Stat
          label="Pending changes"
          value={pending}
          hint="Waiting for approval"
          icon="git-pull-request"
          href="/changes?state=Pending"
        />
        <Stat
          label="Expiring licenses"
          value={expiring(90)}
          hint={`${expiring(30)} in 30 days · ${expiring(60)} in 60 · ${expiring(90)} in 90`}
          icon="key-round"
          href="/licenses"
        />
        <Stat
          label="Data quality score"
          value={`${qualityScore(cis)} / 100`}
          hint={`${cis.filter(isStale).length} stale records`}
          icon="badge-check"
          href="/data-quality"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <TrendChart incidents={incidents} />
        <ActivityCard audit={data.audit} users={data.users} types={data.ciTypes} cis={data.cis} />
      </div>

      <ServiceRow services={data.services} cis={data.cis} incidents={data.incidents} />

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <HBar title="CIs by type" data={byType} href="/cis" />
        <Card>
          <CardHeader>
            <CardTitle>{t("CIs by status")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-center gap-4">
            <div className="relative">
              <ChartContainer
                className="mx-auto aspect-square h-44"
                config={{ n: { label: "CIs" } }}
              >
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                  <Pie
                    data={byStatus.filter((s) => s.n)}
                    dataKey="n"
                    nameKey="name"
                    innerRadius="68%"
                    outerRadius="96%"
                    paddingAngle={2}
                    stroke="none"
                    cornerRadius={3}
                  >
                    {byStatus
                      .filter((s) => s.n)
                      .map((s) => (
                        <Cell key={s.name} fill={STATUS_COLOR[s.name]} />
                      ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
                <span className="text-2xl font-semibold">{cis.length}</span>
                <span className="text-xs text-muted-foreground">CIs</span>
              </div>
            </div>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-2">
              {byStatus.map((s) => (
                <li key={s.name}>
                  <Link
                    href={`/cis?status=${encodeURIComponent(s.name)}`}
                    className="flex items-center gap-2 text-sm hover:underline"
                  >
                    <i
                      className="size-2.5 rounded-sm"
                      style={{ background: STATUS_COLOR[s.name] }}
                    />
                    {t(s.name)}
                    <span className="ml-auto tabular-nums">{s.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4 lg:col-span-2 lg:flex-row xl:col-span-1 xl:flex-col [&>*]:lg:flex-1 [&>*:first-child]:shrink-0 [&>*:first-child]:xl:flex-none">
          <HBar title="Equipment age" data={ages} />
          <Card>
            <CardHeader>
              <CardTitle>{t("Quick actions")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {can("tickets") && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/incidents?new=1" />}
                >
                  <CircleAlert />
                  {t("New incident")}
                </Button>
              )}
              {can("tickets") && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/changes?new=1" />}
                >
                  <Icon name="git-pull-request" />
                  {t("New change")}
                </Button>
              )}
              {can("discovery") && (
                <Button variant="outline" nativeButton={false} render={<Link href="/discovery" />}>
                  <Radar />
                  {t("Run scan")}
                </Button>
              )}
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/import-export" />}
              >
                <ArrowLeftRight />
                {t("Import / Export")}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("Top CIs by incidents")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-x-10 md:grid-cols-2">
          {top.map(([id, n]) => (
            <div key={id} className="flex items-center gap-4 border-b py-2.5">
              <CiLink id={id} className="w-44 shrink-0" />
              <div className="h-2 flex-1 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-(--chart-1)"
                  style={{ width: `${(n / top[0][1]) * 100}%` }}
                />
              </div>
              <span className="w-6 text-right tabular-nums">{n}</span>
            </div>
          ))}
          {!top.length && <p className="text-muted-foreground">No incidents for these filters.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export function DashboardView() {
  return (
    <Resource keys={KEYS} skeleton="dashboard">
      {(data) => <Dashboard data={data} />}
    </Resource>
  );
}
