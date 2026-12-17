"use client";
import { Pause, Play, Plus, Radar, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmButton, FormRow, SimpleSelect, toOptions } from "@/components/cmdb/controls";
import { DataTable } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { createCis, finishScan, newId, scansApi } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { SCAN_PROTOCOLS, type Database, type DiscoveredDevice, type DiscoveryScan } from "@/types";

const KEYS = ["scans", "credentials", "cis", "ciTypes"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const PREFIX: Record<string, string> = { SNMP: "sw", WMI: "win", SSH: "lnx", Agent: "ep" };
const TYPE_FOR: Record<string, string> = {
  SNMP: "network",
  WMI: "vm",
  SSH: "server",
  Agent: "workstation",
};
/** Is an address inside a CIDR range such as 10.10.0.0/22? */
const ipToNumber = (ip: string) => ip.split(".").reduce((n, part) => n * 256 + Number(part), 0);
const rangeOf = (range: string) => {
  const [net, bits] = range.split("/");
  const size = 2 ** (32 - Number(bits));
  return { start: Math.floor(ipToNumber(net) / size) * size, size };
};
function inRange(ip: string, range: string): boolean {
  const { start, size } = rangeOf(range);
  const n = ipToNumber(ip);
  return n >= start && n < start + size;
}
/** An address inside the range, as close to `offset` as the range allows. */
function addressIn(range: string, offset: number): string {
  const { start, size } = rangeOf(range);
  const n = start + Math.min(offset, size - 1);
  return [24, 16, 8, 0].map((shift) => Math.floor(n / 2 ** shift) % 256).join(".");
}
const CIDR = /^(\d{1,3}\.){3}\d{1,3}(\/([89]|[12]\d|3[0-2]))$/;
const CRON = /^(\S+\s+){4}\S+$/;

function NewScan({ open, onClose, data }: { open: boolean; onClose: () => void; data: Data }) {
  const tenantId = useSession((s) => s.tenantId);
  const [f, setF] = useState({
    name: "",
    protocol: "SSH",
    range: "10.10.0.0/24",
    credentialId: data.credentials[0]?.id ?? "",
    schedule: "Daily",
    cron: "0 2 * * *",
  });
  const [tried, setTried] = useState(false);
  const credentialId = data.credentials.some((c) => c.id === f.credentialId)
    ? f.credentialId
    : (data.credentials[0]?.id ?? "");
  const errors = {
    credential: credentialId ? "" : "Add one in Security & Credentials first",
    name: f.name.trim() ? "" : "Name is required",
    range: CIDR.test(f.range) ? "" : "Use CIDR notation, such as 10.10.0.0/24",
    cron: f.schedule !== "Cron" || CRON.test(f.cron.trim()) ? "" : "Use five cron fields",
  };
  const submit = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const scan: DiscoveryScan = {
      id: newId("SCN"),
      name: f.name.trim(),
      protocol: f.protocol as DiscoveryScan["protocol"],
      range: f.range,
      credentialId,
      schedule: f.schedule as DiscoveryScan["schedule"],
      cron: f.schedule === "Cron" ? f.cron : "",
      enabled: f.schedule !== "Manual",
      runs: [],
      results: [],
      tenantId: tenantId === "all" ? "T-1" : tenantId,
    };
    void runAction(() => scansApi.create(scan), "Scan created", "Use Run now to start it.");
    setTried(false);
    setF({ ...f, name: "" });
    onClose();
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : "");
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New discovery scan</DialogTitle>
          <DialogDescription>
            Scans are simulated. Nothing on your network is contacted.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Name" required error={err("name")} className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="DC2 Linux hosts"
              />
            )}
          </FormRow>
          <FormRow label="Protocol">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.protocol}
                onChange={(v) => setF({ ...f, protocol: v })}
                options={toOptions(SCAN_PROTOCOLS)}
              />
            )}
          </FormRow>
          <FormRow label="IP range" required error={err("range")}>
            {(id) => (
              <Input
                id={id}
                value={f.range}
                onChange={(e) => setF({ ...f, range: e.target.value })}
              />
            )}
          </FormRow>
          <FormRow label="Credential" hint="From the credential vault" error={err("credential")}>
            {(id) => (
              <SimpleSelect
                id={id}
                value={credentialId}
                onChange={(v) => setF({ ...f, credentialId: v })}
                options={data.credentials.map((c) => ({
                  value: c.id,
                  label: `${c.name} (${c.kind})`,
                }))}
              />
            )}
          </FormRow>
          <FormRow label="Schedule">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.schedule}
                onChange={(v) => setF({ ...f, schedule: v })}
                options={toOptions(["Daily", "Weekly", "Cron", "Manual"])}
              />
            )}
          </FormRow>
          {f.schedule === "Cron" && (
            <FormRow label="Cron expression" error={err("cron")} className="sm:col-span-2">
              {(id) => (
                <Input
                  id={id}
                  className="font-mono"
                  value={f.cron}
                  onChange={(e) => setF({ ...f, cron: e.target.value })}
                />
              )}
            </FormRow>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Create scan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface Live {
  scanId: string;
  progress: number;
  devices: DiscoveredDevice[];
  started: number;
}
function Discovery({ data }: { data: Data }) {
  const url = useUrlState();
  const [creating, setCreating] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  const scan = data.scans.find((s) => s.id === url.get("id")) ?? data.scans[0];
  const running = live?.scanId === scan?.id ? live : null;

  const run = (s: DiscoveryScan) => {
    if (timer.current) return;
    const known = data.cis
      .filter(
        (c) =>
          c.tenantId === s.tenantId &&
          c.ipAddress &&
          inRange(c.ipAddress, s.range) &&
          c.status === "Active" &&
          (s.protocol === "SNMP"
            ? ["network", "firewall", "storage"]
            : s.protocol === "Agent"
              ? ["workstation"]
              : ["server", "vm"]
          ).includes(c.typeId),
      )
      .slice(0, 13);
    const n = s.runs.length + 1;
    const queue: DiscoveredDevice[] = known.map((c, i) => ({
      ip: c.ipAddress,
      hostname: c.name,
      kind: data.ciTypes.find((t) => t.id === c.typeId)?.name ?? "",
      outcome: i % 6 === 2 ? "updated" : "unchanged",
    }));
    const typeName = data.ciTypes.find((t) => t.id === TYPE_FOR[s.protocol])?.name ?? "";
    [4, 9].forEach((at, i) =>
      queue.splice(at, 0, {
        ip: addressIn(s.range, 200 + i + (n % 40)),
        hostname: `${PREFIX[s.protocol]}-found-${s.id.slice(-3).toLowerCase()}-${n}${i}`,
        kind: typeName,
        outcome: "new",
      }),
    );
    const started = Date.now();
    let i = 0;
    setLive({ scanId: s.id, progress: 0, devices: [], started });
    timer.current = setInterval(() => {
      i++;
      const found = queue.slice(0, i);
      setLive({
        scanId: s.id,
        progress: Math.min(100, Math.round((i / queue.length) * 100)),
        devices: found,
        started,
      });
      if (i < queue.length) return;
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      const count = (o: DiscoveredDevice["outcome"]) => queue.filter((d) => d.outcome === o).length;
      void runAction(
        () =>
          finishScan(
            s.id,
            {
              id: newId("RUN"),
              startedAt: new Date(started).toISOString(),
              durationSec: Math.round((Date.now() - started) / 1000),
              found: queue.length,
              created: count("new"),
              updated: count("updated"),
              status: "Completed",
            },
            queue,
          ),
        `${s.name} finished`,
        `${queue.length} devices found, ${count("new")} new`,
      ).then(() => setLive(null));
    }, 380);
  };
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setLive(null);
    toast.info("Scan stopped. Results were discarded.");
  };
  const add = (s: DiscoveryScan, d: DiscoveredDevice) =>
    void runAction(
      async () => {
        await createCis([
          {
            name: d.hostname,
            typeId: TYPE_FOR[s.protocol],
            status: "Active",
            environment: "Prod",
            ownerId: null,
            location: "",
            ipAddress: d.ip,
            tenantId: s.tenantId,
            lifecycleStage: "Deployed",
            purchaseDate: null,
            warrantyExpiry: null,
            source: "Discovery",
            attributes: {},
            tags: ["discovered"],
          },
        ]);
        await scansApi.update(s.id, {
          results: s.results.map((x) =>
            x.hostname === d.hostname ? { ...x, outcome: "unchanged" } : x,
          ),
        });
      },
      "Added to the CMDB",
      d.hostname,
    );
  const devices = running ? [...running.devices].reverse() : (scan?.results ?? []);
  const known = new Map(data.cis.map((c) => [c.name, c.id]));

  return (
    <>
      <PageActions>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          New scan
        </Button>
      </PageActions>
      <NewScan open={creating} onClose={() => setCreating(false)} data={data} />
      {!scan ? (
        <EmptyState
          icon={Radar}
          title="No scans yet"
          text="Create one to find devices on your network."
          action={<Button onClick={() => setCreating(true)}>New scan</Button>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
          <ul className="flex flex-col gap-2">
            {data.scans.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={s.id === scan.id}
                  onClick={() => url.set({ id: s.id })}
                  className={cn(
                    "glass w-full p-3.5 text-left focus-visible:outline-2",
                    s.id === scan.id && "border-primary/60!",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{s.name}</span>
                    {live?.scanId === s.id ? (
                      <span className="text-xs text-(--link)">Running {live.progress}%</span>
                    ) : s.runs[0] ? (
                      <StatusBadge value={s.runs[0].status} />
                    ) : (
                      <StatusBadge value="New" />
                    )}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {s.protocol} · {s.range} ·{" "}
                    {s.enabled ? (s.schedule === "Cron" ? s.cron : s.schedule) : "Paused"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>{scan.name}</CardTitle>
                <CardDescription>
                  {scan.protocol} on {scan.range}, using{" "}
                  {data.credentials.find((c) => c.id === scan.credentialId)?.name ??
                    "a removed credential"}
                </CardDescription>
                <CardAction className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs">
                    <Switch
                      checked={scan.enabled}
                      onCheckedChange={(v) =>
                        void runAction(
                          () => scansApi.update(scan.id, { enabled: v }),
                          v ? "Schedule on" : "Schedule paused",
                        )
                      }
                    />
                    <span className="hidden sm:inline">Scheduled</span>
                  </label>
                  {running ? (
                    <Button variant="outline" onClick={stop}>
                      <Pause />
                      Stop
                    </Button>
                  ) : (
                    <Button disabled={live !== null} onClick={() => run(scan)}>
                      <Play />
                      Run now
                    </Button>
                  )}
                </CardAction>
              </CardHeader>
              <CardContent>
                {running && (
                  <div className="mb-4" role="status">
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <Radar className="size-4 animate-spin [animation-duration:3s]" />
                        Scanning {scan.range}
                      </span>
                      <span className="tabular-nums">{running.devices.length} found</span>
                    </div>
                    <Progress value={running.progress} aria-label="Scan progress" />
                  </div>
                )}
                {devices.length ? (
                  <ul className="max-h-80 overflow-y-auto">
                    {devices.map((d) => (
                      <li
                        key={d.hostname}
                        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2 last:border-0 animate-in fade-in slide-in-from-top-1"
                      >
                        <span className="w-28 font-mono text-xs text-muted-foreground">{d.ip}</span>
                        {known.has(d.hostname) ? (
                          <Link
                            href={`/cis/${known.get(d.hostname)}`}
                            className="font-medium hover:underline"
                          >
                            {d.hostname}
                          </Link>
                        ) : (
                          <span className="font-medium">{d.hostname}</span>
                        )}
                        <span className="text-xs text-muted-foreground">{d.kind}</span>
                        <span className="ml-auto flex items-center gap-2">
                          <StatusBadge value={d.outcome} />
                          {!running && !known.has(d.hostname) && (
                            <Button size="sm" variant="outline" onClick={() => add(scan, d)}>
                              Add to CMDB
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-muted-foreground">
                    {running
                      ? "Waiting for the first response…"
                      : "No results yet. Run the scan to find devices."}
                  </p>
                )}
              </CardContent>
            </Card>
            <section>
              <h2 className="mb-2 px-1 font-medium">Scan history</h2>
              <DataTable
                key={scan.id}
                rows={scan.runs}
                showColumnToggle={false}
                pageSize={6}
                columns={[
                  {
                    id: "when",
                    header: "Started",
                    value: (r) => r.startedAt,
                    cell: (r) => fmtDateTime(r.startedAt),
                  },
                  {
                    id: "dur",
                    header: "Duration",
                    value: (r) => r.durationSec,
                    cell: (r) => `${r.durationSec}s`,
                    align: "right",
                  },
                  { id: "found", header: "Found", value: (r) => r.found, align: "right" },
                  { id: "new", header: "New", value: (r) => r.created, align: "right" },
                  { id: "upd", header: "Updated", value: (r) => r.updated, align: "right" },
                  {
                    id: "st",
                    header: "Status",
                    value: (r) => r.status,
                    cell: (r) => <StatusBadge value={r.status} />,
                  },
                ]}
                initialSort={{ id: "when", desc: true }}
                empty={
                  <p className="glass p-6 text-center text-sm text-muted-foreground">
                    This scan has not run yet.
                  </p>
                }
              />
            </section>
            <ConfirmButton
              variant="ghost"
              className="self-start"
              disabled={running !== null}
              title={`Delete ${scan.name}?`}
              text="Its history and schedule are removed. CIs it found stay in the CMDB."
              onConfirm={() =>
                void runAction(() => scansApi.remove(scan.id), "Scan deleted").then(() =>
                  url.set({ id: null }),
                )
              }
            >
              <Trash2 />
              Delete scan
            </ConfirmButton>
          </div>
        </div>
      )}
    </>
  );
}
export const DiscoveryView = () => (
  <Resource keys={KEYS}>{(data) => <Discovery data={data} />}</Resource>
);
