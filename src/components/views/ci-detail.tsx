"use client";
import { useTenant } from "@/hooks/use-tenant";
import { CircleCheck, Link2, Pencil, Printer, Trash2, Waypoints } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AuditDiff } from "@/components/cmdb/audit-diff";
import {
  CiLink,
  CiPicker,
  ConfirmButton,
  Details,
  FormRow,
  Meter,
  SimpleSelect,
  UserName,
} from "@/components/cmdb/controls";
import { CiGraph, layoutLayers } from "@/components/cmdb/graph";
import { QrLabel } from "@/components/cmdb/qr-label";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions, PageShell } from "@/components/layout/page-shell";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { addRelationship, deleteCis, removeRelationship } from "@/lib/api";
import { cvssLabel, isStale, missingFields, walk, fieldLabel } from "@/lib/domain";
import { daysUntil, fmtAgo, fmtDate, fmtDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import { useUi } from "@/stores/ui";
import {
  LIFECYCLE_STAGES,
  RELATION_TYPES,
  type CI,
  type Database,
  type RelationType,
} from "@/types";

const KEYS = [
  "cis",
  "ciTypes",
  "relationships",
  "incidents",
  "changes",
  "problems",
  "licenses",
  "vulnerabilities",
  "drift",
  "baselines",
  "audit",
  "tenants",
  "services",
] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;

/** Dialog used here and on the Relationship Map to pick a relationship type. */
export function RelationDialog({
  open,
  onOpenChange,
  sourceId,
  targetId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sourceId: string;
  targetId?: string;
}) {
  const [type, setType] = useState<RelationType>("depends_on");
  const [target, setTarget] = useState<string[]>([]);
  const chosen = targetId ?? target[0];
  const close = () => {
    setTarget([]);
    onOpenChange(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add relationship</DialogTitle>
          <DialogDescription>The first CI relies on the second one.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <FormRow label="From">
            {() => (
              <div className="rounded-lg border px-2.5 py-1.5">
                <CiLink id={sourceId} />
              </div>
            )}
          </FormRow>
          <FormRow label="Relationship">
            {(id) => (
              <SimpleSelect
                id={id}
                value={type}
                onChange={(v) => setType(v as RelationType)}
                options={RELATION_TYPES.map((r) => ({ value: r, label: humanize(r) }))}
              />
            )}
          </FormRow>
          <FormRow label="To">
            {(id) =>
              targetId ? (
                <div className="rounded-lg border px-2.5 py-1.5">
                  <CiLink id={targetId} />
                </div>
              ) : (
                <CiPicker id={id} value={target} onChange={setTarget} />
              )
            }
          </FormRow>
        </div>
        <DialogFooter>
          <Button
            disabled={!chosen}
            onClick={() => {
              void runAction(() => addRelationship(sourceId, chosen, type), "Relationship added");
              close();
            }}
          >
            Add relationship
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TicketList({
  title,
  items,
  base,
}: {
  title: string;
  base: string;
  items: { id: string; title: string; status: string }[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {title} <span className="text-muted-foreground">{items.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <ul>
            {items.map((x) => (
              <li key={x.id} className="flex items-center gap-3 border-b py-2.5 last:border-0">
                <span className="font-mono text-xs text-muted-foreground">{x.id}</span>
                <Link
                  href={`${base}?id=${x.id}`}
                  className="min-w-0 flex-1 truncate hover:underline"
                >
                  {x.title}
                </Link>
                <StatusBadge value={x.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">None linked to this CI.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Detail({ ci, data }: { ci: CI; data: Data }) {
  const url = useUrlState();
  const router = useRouter();
  const { canCi } = usePermissions();
  const setUi = useUi((s) => s.set);
  const [linking, setLinking] = useState(false);
  const type = data.ciTypes.find((t) => t.id === ci.typeId);
  const canEdit = canCi("edit", ci);
  const missing = missingFields(ci, type);
  const rels = data.relationships.filter((r) => r.sourceId === ci.id || r.targetId === ci.id);
  const near = useMemo(() => {
    const up = walk([ci.id], data.relationships, "upstream", 1)
      .map((n) => n.id)
      .slice(0, 12);
    const down = walk([ci.id], data.relationships, "downstream", 1)
      .map((n) => n.id)
      .filter((x) => !up.includes(x))
      .slice(0, 12);
    const ids = new Set([...up, ci.id, ...down]);
    return {
      cis: data.cis.filter((c) => ids.has(c.id)),
      positions: layoutLayers([up, [ci.id], down], 5),
    };
  }, [ci.id, data.cis, data.relationships]);
  const incidents = data.incidents.filter((i) => i.ciIds.includes(ci.id));
  const changes = data.changes.filter(
    (c) => c.ciIds.includes(ci.id) || c.impactedCiIds.includes(ci.id),
  );
  const problems = data.problems.filter((p) => p.ciIds.includes(ci.id));
  const licenses = data.licenses.filter((l) => l.ciIds.includes(ci.id));
  const vulns = data.vulnerabilities.filter((v) => v.affectedCiIds.includes(ci.id));
  const drift = data.drift.filter((d) => d.ciId === ci.id);
  const history = data.audit.filter((a) => a.subject === "ci" && a.subjectId === ci.id);
  const services = data.services.filter(
    (s) => s.ciId === ci.id || s.supportingCiIds.includes(ci.id),
  );
  const stageIndex = LIFECYCLE_STAGES.indexOf(ci.lifecycleStage);
  const tabs: [string, string, number?][] = [
    ["overview", "Overview"],
    ["attributes", "Attributes"],
    ["relationships", "Relationships", rels.length],
    ["tickets", "Tickets", incidents.length + changes.length + problems.length],
    ["lifecycle", "Lifecycle"],
    ["licenses", "Licenses", licenses.length],
    ["vulnerabilities", "Vulnerabilities", vulns.length],
    ["drift", "Drift", drift.length],
    ["history", "History", history.length],
    ["qr", "QR label"],
  ];

  return (
    <>
      <PageActions>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={`/relationships?root=${ci.id}`} />}
        >
          <Waypoints />
          Open in map
        </Button>
        {canEdit && (
          <Button variant="outline" onClick={() => setUi({ ciForm: ci.id })}>
            <Pencil />
            Edit
          </Button>
        )}
        {canCi("delete", ci) && (
          <ConfirmButton
            variant="destructive"
            title={`Delete ${ci.name}?`}
            text={`${rels.length} relationships will be removed with it. You can undo this for 20 seconds. The audit trail keeps a record.`}
            onConfirm={() => {
              void runAction(() => deleteCis([ci.id]), "CI deleted", ci.name, {
                run: (restore) => restore(),
                success: "CI restored with its links",
              });
              router.push("/cis");
            }}
          >
            <Trash2 />
            Delete
          </ConfirmButton>
        )}
      </PageActions>
      <div className="glass flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <span className="grid size-11 place-items-center rounded-xl border bg-muted/50">
          <Icon name={type?.icon ?? "box"} className="size-5" />
        </span>
        <div>
          <p className="font-medium">{type?.name}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {ci.id}
            {ci.ipAddress && ` · ${ci.ipAddress}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge value={ci.status} />
          <StatusBadge value={ci.health} />
          {isStale(ci) && <StatusBadge value="warning" />}
        </div>
        <div className="ml-auto w-44">
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-muted-foreground">Completeness</span>
            <span>{ci.completenessScore}%</span>
          </div>
          <Meter
            label="Completeness"
            value={ci.completenessScore}
            tone={ci.completenessScore >= 90 ? "ok" : "warn"}
          />
        </div>
      </div>
      <Tabs
        value={url.get("tab", "overview")}
        onValueChange={(v) => url.set({ tab: String(v) })}
        className="mt-1 gap-4"
      >
        <div className="overflow-x-auto [scrollbar-width:none]">
          <TabsList className="h-9! rounded-full">
            {tabs.map(([v, l, n]) => (
              <TabsTrigger key={v} value={v} className="rounded-full px-3">
                {l}
                {Boolean(n) && (
                  <span className="text-xs text-muted-foreground tabular-nums">{n}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <Details
                rows={[
                  ["Owner", <UserName key="o" id={ci.ownerId} />],
                  ["Environment", ci.environment],
                  ["Location", ci.location || "Not set"],
                  ["Tenant", data.tenants.find((t) => t.id === ci.tenantId)?.name],
                  ["Source", ci.source],
                  ["Last seen", fmtAgo(ci.lastSeen)],
                  ["Purchased", fmtDate(ci.purchaseDate)],
                  [
                    "Warranty",
                    ci.warrantyExpiry
                      ? `${fmtDate(ci.warrantyExpiry)}${daysUntil(ci.warrantyExpiry) < 0 ? " (expired)" : ""}`
                      : "Not set",
                  ],
                  ["Lifecycle stage", ci.lifecycleStage],
                  ["Tags", ci.tags.join(", ") || "None"],
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Needs attention</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {missing.length > 0 && (
                <p>
                  Missing: <span className="text-warn">{missing.join(", ")}</span>
                </p>
              )}
              {isStale(ci) && <p className="text-warn">Not seen for more than 30 days.</p>}
              {!missing.length && !isStale(ci) && (
                <p className="flex items-center gap-2 text-ok">
                  <CircleCheck className="size-4" />
                  This record is complete and current.
                </p>
              )}
              {missing.length > 0 && canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() => setUi({ ciForm: ci.id })}
                >
                  Fill in missing fields
                </Button>
              )}
              <div className="mt-3 border-t pt-3">
                <p className="mb-1 text-muted-foreground">Supports services</p>
                {services.map((s) => (
                  <Link
                    key={s.id}
                    href={`/service-map?service=${s.id}`}
                    className="block hover:underline"
                  >
                    {s.name}
                  </Link>
                ))}
                {!services.length && <p>No direct links</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="attributes">
          <Card>
            <CardContent>
              <Details
                rows={(type?.attributes ?? []).map((a) => {
                  const v = ci.attributes[a.key];
                  return [
                    a.label,
                    v === null || v === undefined || v === "" ? (
                      <span key={a.key} className="text-warn">
                        Not set
                      </span>
                    ) : typeof v === "boolean" ? (
                      v ? (
                        "Yes"
                      ) : (
                        "No"
                      )
                    ) : a.type === "date" ? (
                      fmtDate(String(v))
                    ) : (
                      String(v)
                    ),
                  ];
                })}
              />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="relationships" className="grid gap-4 xl:grid-cols-5">
          <CiGraph
            label={`Direct relationships of ${ci.name}`}
            className="h-96 xl:col-span-3"
            cis={near.cis}
            types={data.ciTypes}
            relationships={data.relationships}
            positions={near.positions}
            rootId={ci.id}
            onSelect={(id) => id !== ci.id && router.push(`/cis/${id}?tab=relationships`)}
          />
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Linked CIs</CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mb-2"
                  onClick={() => setLinking(true)}
                >
                  <Link2 />
                  Add relationship
                </Button>
              )}
              <ul className="max-h-72 overflow-y-auto">
                {rels.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 border-b py-2 last:border-0">
                    <span className="w-24 shrink-0 text-xs text-muted-foreground">
                      {r.sourceId === ci.id ? humanize(r.type) : "Required by"}
                    </span>
                    <CiLink
                      id={r.sourceId === ci.id ? r.targetId : r.sourceId}
                      className="flex-1"
                    />
                    {canEdit && (
                      <ConfirmButton
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove relationship"
                        title="Remove this relationship?"
                        text="Impact analysis will no longer follow this link."
                        confirmLabel="Remove"
                        onConfirm={() =>
                          void runAction(() => removeRelationship(r.id), "Relationship removed")
                        }
                      >
                        <Trash2 />
                      </ConfirmButton>
                    )}
                  </li>
                ))}
              </ul>
              {!rels.length && <p className="text-muted-foreground">No relationships yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="tickets" className="grid gap-4 lg:grid-cols-3">
          <TicketList title="Incidents" base="/incidents" items={incidents} />
          <TicketList
            title="Changes"
            base="/changes"
            items={changes.map((c) => ({ ...c, status: c.state }))}
          />
          <TicketList title="Problems" base="/problems" items={problems} />
        </TabsContent>
        <TabsContent value="lifecycle">
          <Card>
            <CardContent>
              <ol className="flex flex-col gap-0 md:flex-row">
                {LIFECYCLE_STAGES.map((s, i) => (
                  <li
                    key={s}
                    aria-current={i === stageIndex ? "step" : undefined}
                    className="relative flex flex-1 gap-3 pb-6 md:flex-col md:pb-0"
                  >
                    <span
                      className={cn(
                        "z-10 grid size-7 shrink-0 place-items-center rounded-full border bg-popover text-xs",
                        i < stageIndex && "border-ok/50 text-ok",
                        i === stageIndex && "border-primary bg-primary text-primary-foreground",
                      )}
                    >
                      {i < stageIndex ? <CircleCheck className="size-4" /> : i + 1}
                    </span>
                    {i < LIFECYCLE_STAGES.length - 1 && (
                      <span className="absolute top-7 bottom-0 left-3.5 w-px bg-border md:top-3.5 md:right-0 md:bottom-auto md:left-7 md:h-px md:w-auto" />
                    )}
                    <div>
                      <p className={cn("font-medium", i > stageIndex && "text-muted-foreground")}>
                        {s}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {i === 0 && ci.purchaseDate
                          ? fmtDate(ci.purchaseDate)
                          : i === stageIndex
                            ? "Current stage"
                            : i < stageIndex
                              ? "Done"
                              : "Not reached"}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="licenses">
          {licenses.length ? (
            <Card>
              <CardContent>
                {licenses.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center gap-4 border-b py-2.5 last:border-0"
                  >
                    <span className="font-medium">{l.name}</span>
                    <span className="text-muted-foreground">{l.vendor}</span>
                    <span className="ml-auto">Expires {fmtDate(l.expiry)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              title="No licenses linked"
              text="Link this CI to a Software License CI to track entitlement."
            />
          )}
        </TabsContent>
        <TabsContent value="vulnerabilities">
          {vulns.length ? (
            <Card>
              <CardContent>
                {vulns.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center gap-4 border-b py-2.5 last:border-0"
                  >
                    <StatusBadge value={cvssLabel(v.cvss)} />
                    <Link
                      href={`/vulnerabilities?id=${v.id}`}
                      className="font-mono text-xs hover:underline"
                    >
                      {v.cve}
                    </Link>
                    <span>{v.title}</span>
                    <span className="ml-auto text-muted-foreground">
                      {v.software} {v.affectedVersion}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              title="No known vulnerabilities"
              text="Installed versions do not match any CVE in the list."
            />
          )}
        </TabsContent>
        <TabsContent value="drift">
          {drift.length ? (
            <Card>
              <CardContent>
                {drift.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center gap-4 border-b py-2.5 last:border-0"
                  >
                    <span className="font-medium">{fieldLabel(d.field, data.ciTypes)}</span>
                    <span className="text-muted-foreground">Expected {d.expected}</span>
                    <span>Found {d.actual}</span>
                    <span className="ml-auto">
                      <StatusBadge value={d.status} />
                    </span>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  nativeButton={false}
                  render={<Link href="/baselines" />}
                >
                  Review in Baselines
                </Button>
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              title="No drift detected"
              text={
                data.baselines.some((b) => b.ciId === ci.id)
                  ? "This CI matches its baseline."
                  : "This CI has no baseline yet."
              }
              action={
                <Button variant="outline" nativeButton={false} render={<Link href="/baselines" />}>
                  Open Baselines
                </Button>
              }
            />
          )}
        </TabsContent>
        <TabsContent value="history">
          {history.length ? (
            <Card>
              <CardContent>
                {history.map((e) => (
                  <div
                    key={e.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2.5 last:border-0"
                  >
                    <span className="w-36 text-xs text-muted-foreground">
                      {fmtDateTime(e.timestamp)}
                    </span>
                    <StatusBadge value={e.action} />
                    <UserName id={e.userId} />
                    <span className="ml-auto">
                      <AuditDiff event={e} />
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <EmptyState title="No changes recorded" text="Edits to this CI will show up here." />
          )}
        </TabsContent>
        <TabsContent value="qr" className="flex flex-wrap items-start gap-4">
          <div className="print-area w-80">
            <QrLabel ci={ci} typeName={type?.name ?? ""} />
          </div>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Print label
          </Button>
        </TabsContent>
      </Tabs>
      <RelationDialog open={linking} onOpenChange={setLinking} sourceId={ci.id} />
    </>
  );
}

export function CiDetailView({ id }: { id: string }) {
  const found = useDb((s) => s.db.cis.find((c) => c.id === id));
  const { allows } = useTenant();
  const { canType } = usePermissions();
  // Only a CI the user may see names the page and the browser tab.
  const name =
    found && allows(found.tenantId) && canType("view", found.typeId) ? found.name : undefined;
  return (
    <PageShell
      page="cis"
      guide="ciDetail"
      title={name ?? id}
      description="Attributes, relationships, tickets and history for this CI"
    >
      <Resource keys={KEYS}>
        {(data) => {
          const ci = data.cis.find((c) => c.id === id);
          return ci && canType("view", ci.typeId) ? (
            <Detail ci={ci} data={data} />
          ) : (
            <EmptyState
              title="This CI is not available"
              text="It may have been deleted, belong to another tenant, or be hidden from your role."
              action={
                <Button nativeButton={false} render={<Link href="/cis" />}>
                  Back to CI Explorer
                </Button>
              }
            />
          );
        }}
      </Resource>
    </PageShell>
  );
}
