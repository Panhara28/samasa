"use client";
import { Pencil, Plus, Workflow } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CiLink,
  CiPicker,
  FormRow,
  Meter,
  SimpleSelect,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { CiGraph, layoutLayers } from "@/components/cmdb/graph";
import { SceneArt } from "@/components/cmdb/scene-art";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { STATUS_COLOR, StatusBadge } from "@/components/cmdb/status";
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
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { createCi, mutate, newId } from "@/lib/api";
import { walk } from "@/lib/domain";
import { useSession } from "@/stores/session";
import { PRIORITIES, type BusinessService, type CI, type Database, type Priority } from "@/types";

const KEYS = ["services", "cis", "ciTypes", "relationships", "users", "incidents"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const worst = (cis: CI[]) =>
  cis.some((c) => c.health === "critical")
    ? "critical"
    : cis.some((c) => c.health === "warning")
      ? "warning"
      : "ok";

/** Keep the service, its CI and its dependency links in step. */
const saveLinks = (s: BusinessService) =>
  mutate((db) => {
    const have = db.relationships.filter((r) => r.sourceId === s.ciId && r.type === "depends_on");
    const extra = s.supportingCiIds
      .filter((id) => !have.some((r) => r.targetId === id))
      .map((targetId) => ({
        id: newId("REL"),
        sourceId: s.ciId,
        targetId,
        type: "depends_on" as const,
        tenantId: s.tenantId,
      }));
    return {
      services: db.services.some((x) => x.id === s.id)
        ? db.services.map((x) => (x.id === s.id ? s : x))
        : [...db.services, s],
      relationships: [
        ...db.relationships.filter(
          (r) => !(have.includes(r) && !s.supportingCiIds.includes(r.targetId)),
        ),
        ...extra,
      ],
    };
  });

function ServiceForm({
  service,
  data,
  onClose,
}: {
  service?: BusinessService;
  data: Data;
  onClose: () => void;
}) {
  const tenant = useSession((s) => s.tenantId);
  const [f, setF] = useState({
    name: service?.name ?? "",
    description: service?.description ?? "",
    criticality: service?.criticality ?? "Medium",
    sla: String(service?.sla ?? 99.5),
    ownerId: service?.ownerId ?? data.users[0].id,
    supportingCiIds: service?.supportingCiIds ?? [],
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await runAction(
      async () => {
        const common = {
          name: f.name.trim(),
          description: f.description,
          criticality: f.criticality as Priority,
          sla: Number(f.sla) || 99,
          ownerId: f.ownerId,
          supportingCiIds: f.supportingCiIds,
        };
        if (service) {
          await saveLinks({ ...service, ...common });
          return;
        }
        const tenantId = tenant === "all" ? "T-1" : tenant;
        const ci = await createCi({
          name: common.name,
          typeId: "service",
          status: "Active",
          environment: "Prod",
          ownerId: f.ownerId,
          location: "",
          ipAddress: "",
          tenantId,
          lifecycleStage: "Deployed",
          purchaseDate: null,
          warrantyExpiry: null,
          source: "Manual",
          attributes: { sla: common.sla },
          tags: [],
        });
        await saveLinks({
          id: newId("SVC"),
          ...common,
          uptime: 100,
          ciId: ci.id,
          art: data.services.length,
          tenantId,
        });
      },
      service ? "Service updated" : "Service created",
      f.name,
    );
    setBusy(false);
    if (ok) onClose();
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
          <DialogTitle>{service ? `Edit ${service.name}` : "New business service"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Name" required className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            )}
          </FormRow>
          <FormRow label="Description" className="sm:col-span-2">
            {(id) => (
              <Textarea
                id={id}
                rows={2}
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
              />
            )}
          </FormRow>
          <FormRow label="Criticality">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.criticality}
                onChange={(v) => setF({ ...f, criticality: v as Priority })}
                options={toOptions(PRIORITIES)}
              />
            )}
          </FormRow>
          <FormRow label="SLA (%)">
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                value={f.sla}
                onChange={(e) => setF({ ...f, sla: e.target.value })}
              />
            )}
          </FormRow>
          <FormRow label="Owner" className="sm:col-span-2">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.ownerId}
                onChange={(v) => setF({ ...f, ownerId: v })}
                options={data.users.map((u) => ({ value: u.id, label: u.name }))}
              />
            )}
          </FormRow>
          <FormRow label="Supporting CIs" className="sm:col-span-2">
            {(id) => (
              <CiPicker
                id={id}
                multiple
                value={f.supportingCiIds}
                onChange={(supportingCiIds) => setF({ ...f, supportingCiIds })}
              />
            )}
          </FormRow>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!f.name.trim() || busy} onClick={() => void save()}>
            Save service
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
function Catalog({ data }: { data: Data }) {
  const { canType } = usePermissions();
  const [form, setForm] = useState<BusinessService | "new" | null>(null);
  const edit = canType("edit", "service");
  const create = canType("create", "service");
  return (
    <>
      {create && (
        <PageActions>
          <Button onClick={() => setForm("new")}>
            <Plus />
            New service
          </Button>
        </PageActions>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.services.map((s) => {
          const support = data.cis.filter((c) => s.supportingCiIds.includes(c.id));
          const open = data.incidents.filter(
            (i) => !i.resolvedAt && i.ciIds.some((id) => s.supportingCiIds.includes(id)),
          ).length;
          return (
            <article key={s.id} className="glass flex flex-col p-1.5 text-sm">
              <div className="relative h-32 overflow-hidden rounded-[0.85rem]">
                <SceneArt variant={s.art} className="size-full" />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-3">
                <div>
                  <h2 className="text-base font-medium">{s.name}</h2>
                  <p className="text-muted-foreground">{s.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge value={worst(support)} />
                  <span className="rounded-full border px-2 py-0.5 text-xs">
                    {s.criticality} priority
                  </span>
                  {open > 0 && (
                    <span className="rounded-full border border-warn/30 px-2 py-0.5 text-xs text-warn">
                      {open} open incidents
                    </span>
                  )}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-muted-foreground">Uptime against {s.sla}% SLA</span>
                    <span className={s.uptime >= s.sla ? "text-ok" : "text-crit"}>
                      {s.uptime}% {s.uptime >= s.sla ? "met" : "missed"}
                    </span>
                  </div>
                  <Meter
                    label="Uptime"
                    value={Math.max(0, s.uptime - 97)}
                    max={3}
                    tone={s.uptime >= s.sla ? "ok" : "crit"}
                  />
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {support.map((c) => (
                    <CiLink key={c.id} id={c.id} className="text-xs" />
                  ))}
                  {!support.length && (
                    <span className="text-xs text-muted-foreground">No supporting CIs linked</span>
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                  <span className="truncate text-xs text-muted-foreground">
                    Owner: <UserName id={s.ownerId} />
                  </span>
                  <span className="flex gap-1.5">
                    {edit && (
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label={`Edit ${s.name}`}
                        onClick={() => setForm(s)}
                      >
                        <Pencil />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      nativeButton={false}
                      render={<Link href={`/service-map?service=${s.id}`} />}
                    >
                      <Workflow />
                      Open map
                    </Button>
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!data.services.length && <EmptyState title="No business services in this tenant" />}
      {form && (
        <ServiceForm
          data={data}
          service={form === "new" ? undefined : form}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}
export const ServicesView = () => (
  <Resource keys={KEYS} skeleton="cards">
    {(data) => <Catalog data={data} />}
  </Resource>
);

const LAYERS: { label: string; types: string[] }[] = [
  { label: "Service", types: ["service"] },
  { label: "Application", types: ["application", "middleware"] },
  { label: "Server", types: ["vm", "server", "cloud"] },
  { label: "Database", types: ["database", "storage"] },
  { label: "Network", types: ["network", "firewall"] },
];
function ServiceMap({ data }: { data: Data }) {
  const url = useUrlState();
  const router = useRouter();
  const s = data.services.find((x) => x.id === url.get("service")) ?? data.services[0];
  const g = useMemo(() => {
    if (!s) return null;
    const ids = new Set([
      s.ciId,
      ...walk([s.ciId], data.relationships, "downstream", 6).map((n) => n.id),
    ]);
    const cis = data.cis.filter((c) => ids.has(c.id));
    const layers = LAYERS.map((l) => cis.filter((c) => l.types.includes(c.typeId)));
    const shown = layers.flat();
    return {
      layers,
      shown,
      positions: layoutLayers(
        layers.map((l) => [...l].sort((a, b) => a.typeId.localeCompare(b.typeId)).map((c) => c.id)),
        9,
        true,
      ),
    };
  }, [s, data]);
  if (!s || !g)
    return (
      <EmptyState
        title="No business services in this tenant"
        text="Switch tenant or create a service in the catalog."
      />
    );
  return (
    <>
      <div className="glass flex flex-wrap items-center gap-x-6 gap-y-3 p-3 text-sm">
        <SimpleSelect
          label="Business service"
          className="sm:w-64"
          value={s.id}
          onChange={(v) => url.set({ service: v })}
          options={data.services.map((x) => ({ value: x.id, label: x.name }))}
        />
        {LAYERS.map((l, i) => {
          const cis = g.layers[i];
          return (
            <div key={l.label} className="flex items-center gap-2">
              <span className="text-muted-foreground">
                {l.label} <span className="text-foreground tabular-nums">{cis.length}</span>
              </span>
              {cis.length > 0 && <StatusBadge value={worst(cis)} />}
            </div>
          );
        })}
      </div>
      <CiGraph
        label={`Service map for ${s.name}`}
        className="h-[calc(100svh-18rem)] min-h-[30rem]"
        cis={g.shown}
        types={data.ciTypes}
        relationships={data.relationships}
        positions={g.positions}
        rootId={s.ciId}
        colorBy="health"
        onSelect={(id) => router.push(`/cis/${id}`)}
        minimap
      />
      <div className="flex flex-wrap gap-5 px-1 text-xs text-muted-foreground">
        {(
          [
            ["ok", "Healthy"],
            ["warning", "Warning"],
            ["critical", "Critical"],
            ["unknown", "Not monitored"],
          ] as const
        ).map(([k, l]) => (
          <span key={k} className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm" style={{ background: STATUS_COLOR[k] }} />
            {l}
          </span>
        ))}
        <span className="ml-auto">
          Layers run top to bottom: service, application, server, database, network. Click a node to
          open it.
        </span>
      </div>
    </>
  );
}
export const ServiceMapView = () => (
  <Resource keys={KEYS}>{(data) => <ServiceMap data={data} />}</Resource>
);
