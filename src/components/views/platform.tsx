"use client";
import { usePermissions } from "@/hooks/use-permissions";
import { canUseTenant } from "@/lib/tenancy";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  ShieldCheck,
  Shuffle,
} from "lucide-react";
import { addDays } from "date-fns";
import { useState } from "react";
import {
  ConfirmButton,
  FormRow,
  Meter,
  SimpleSelect,
  Stat,
  toOptions,
} from "@/components/cmdb/controls";
import { DataTable } from "@/components/cmdb/data-table";
import { Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Icon } from "@/components/icon";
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { runAction } from "@/lib/actions";
import {
  backupsApi,
  credentialsApi,
  haNodesApi,
  newId,
  nowIso,
  sleep,
  swapHaRoles,
  takeHaNodeOffline,
  tenantsApi,
} from "@/lib/api";
import { daysUntil, fmtAgo, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import type { BackupJob, Credential, Database } from "@/types";

/* ── Backup & Restore ── */
function Backup({ data }: { data: Pick<Database, "backups"> }) {
  const [job, setJob] = useState<{ label: string; pct: number } | null>(null);
  const [plan, setPlan] = useState({ full: "Weekly", inc: "Daily", keep: "30 days" });
  const run = async (label: string, fn: () => Promise<unknown>, done: string, text?: string) => {
    for (let pct = 0; pct <= 100; pct += 10) {
      setJob({ label, pct });
      await sleep(170);
    }
    await runAction(fn, done, text);
    setJob(null);
  };
  const last = data.backups[0];
  const ok = data.backups.filter((b) => b.status === "Success").length;
  const backup = () =>
    run(
      "Backing up…",
      () =>
        backupsApi.create({
          id: newId("BKP"),
          startedAt: nowIso(),
          type: "Full",
          sizeMb: 4630,
          durationSec: 312,
          status: "Success",
          restoreTest: "Not tested",
        }),
      "Backup finished",
      "Simulated full backup, 4.6 GB",
    );
  const test = (b: BackupJob) =>
    run(
      `Restoring ${b.id} to a sandbox…`,
      () => backupsApi.update(b.id, { restoreTest: "Passed" }),
      "Restore test passed",
      `${b.id} was restored and checked (simulated)`,
    );
  return (
    <>
      <PageActions>
        <Button disabled={job !== null} onClick={() => void backup()}>
          <Save />
          Back up now
        </Button>
      </PageActions>
      {job && (
        <div className="glass p-4 text-sm" role="status">
          <div className="mb-2 flex justify-between">
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" />
              {job.label}
            </span>
            <span className="tabular-nums">{job.pct}%</span>
          </div>
          <Progress value={job.pct} aria-label={job.label} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Last backup" value={fmtAgo(last?.startedAt ?? null)} hint={last?.type} />
        <Stat
          label="Success rate"
          value={`${data.backups.length ? Math.round((ok / data.backups.length) * 100) : 0}%`}
          hint={`${ok} of ${data.backups.length} jobs`}
        />
        <Stat
          label="Stored"
          value={`${(data.backups.reduce((n, b) => n + b.sizeMb, 0) / 1024).toFixed(1)} GB`}
        />
        <Stat
          label="Restore tests passed"
          value={data.backups.filter((b) => b.restoreTest === "Passed").length}
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Schedule</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-4 sm:items-end">
          <FormRow label="Full backup">
            {(id) => (
              <SimpleSelect
                id={id}
                value={plan.full}
                onChange={(full) => setPlan({ ...plan, full })}
                options={toOptions(["Daily", "Weekly", "Monthly"])}
              />
            )}
          </FormRow>
          <FormRow label="Incremental">
            {(id) => (
              <SimpleSelect
                id={id}
                value={plan.inc}
                onChange={(inc) => setPlan({ ...plan, inc })}
                options={toOptions(["Hourly", "Daily", "Off"])}
              />
            )}
          </FormRow>
          <FormRow label="Keep for">
            {(id) => (
              <SimpleSelect
                id={id}
                value={plan.keep}
                onChange={(keep) => setPlan({ ...plan, keep })}
                options={toOptions(["14 days", "30 days", "90 days"])}
              />
            )}
          </FormRow>
          <Button
            variant="outline"
            onClick={() =>
              void runAction(
                () => sleep(400),
                "Schedule saved",
                `Full ${plan.full.toLowerCase()}, incremental ${plan.inc.toLowerCase()}`,
              )
            }
          >
            Save schedule
          </Button>
        </CardContent>
      </Card>
      <DataTable
        rows={data.backups}
        pageSize={10}
        initialSort={{ id: "when", desc: true }}
        columns={[
          {
            id: "when",
            header: "Started",
            value: (b) => b.startedAt,
            cell: (b) => (
              <span>
                {fmtDateTime(b.startedAt)}
                <span className="block font-mono text-[11px] text-muted-foreground">{b.id}</span>
              </span>
            ),
          },
          { id: "type", header: "Type", value: (b) => b.type },
          {
            id: "size",
            header: "Size",
            value: (b) => b.sizeMb,
            cell: (b) => `${b.sizeMb.toLocaleString("en-US")} MB`,
            align: "right",
          },
          {
            id: "dur",
            header: "Duration",
            value: (b) => b.durationSec,
            cell: (b) => `${b.durationSec}s`,
            align: "right",
          },
          {
            id: "st",
            header: "Status",
            value: (b) => b.status,
            cell: (b) => <StatusBadge value={b.status} />,
          },
          {
            id: "rt",
            header: "Restore test",
            value: (b) => b.restoreTest,
            cell: (b) => <StatusBadge value={b.restoreTest} />,
          },
          {
            id: "go",
            header: "Action",
            value: () => "",
            cell: (b) => (
              <Button
                size="sm"
                variant="outline"
                disabled={b.status !== "Success" || job !== null}
                onClick={() => void test(b)}
              >
                <RotateCcw />
                Test restore
              </Button>
            ),
          },
        ]}
      />
    </>
  );
}
export const BackupView = () => (
  <Resource keys={["backups"]}>{(d) => <Backup data={d} />}</Resource>
);

/* ── Tenants ── */
function Tenants({
  data,
}: {
  data: Pick<Database, "tenants" | "cis" | "users" | "incidents" | "services">;
}) {
  const active = useSession((s) => s.tenantId);
  const set = useSession((s) => s.set);
  const { user } = usePermissions();
  // Someone limited to some tenants manages only those, and can't add tenants.
  const everyTenant = !user.tenantIds.length;
  const tenants = data.tenants.filter((t) => canUseTenant(user, t.id));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", code: "", contact: "" });
  return (
    <>
      {everyTenant && (
        <PageActions>
          <Button onClick={() => setOpen(true)}>
            <Plus />
            Add tenant
          </Button>
        </PageActions>
      )}
      {active !== "all" && (
        <p className="glass p-3 text-sm">
          Data is limited to one tenant, so counts for the others read as zero.{" "}
          <Button variant="link" size="sm" onClick={() => set({ tenantId: "all" })}>
            Show all tenants
          </Button>
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tenants.map((t) => (
          <Card key={t.id} className={cn(active === t.id && "border-primary/60!")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Icon name="building-2" className="size-4" />
                {t.name}
                <span className="font-mono text-xs text-muted-foreground">{t.code}</span>
              </CardTitle>
              <CardDescription>{t.contact}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <dl className="grid grid-cols-3 gap-2">
                {[
                  ["CIs", data.cis],
                  ["Services", data.services],
                  ["Incidents", data.incidents],
                ].map(([k, l]) => (
                  <div key={k as string}>
                    <dt className="text-xs text-muted-foreground">{k as string}</dt>
                    <dd className="text-xl font-semibold tabular-nums">
                      {(l as { tenantId: string }[]).filter((x) => x.tenantId === t.id).length}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex items-center justify-between border-t pt-3">
                <label className="flex items-center gap-2">
                  <Switch
                    disabled={active === t.id}
                    checked={t.active}
                    onCheckedChange={(v) =>
                      void runAction(
                        () => tenantsApi.update(t.id, { active: v }),
                        v ? "Tenant activated" : "Tenant paused",
                        t.name,
                      )
                    }
                  />
                  Active
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!t.active}
                  onClick={() => set({ tenantId: active === t.id ? "all" : t.id })}
                >
                  {active === t.id ? "Leave tenant" : "Switch to tenant"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add tenant</DialogTitle>
            <DialogDescription>New tenants start empty.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <FormRow label="Name" required>
              {(id) => (
                <Input
                  id={id}
                  value={f.name}
                  onChange={(e) => setF({ ...f, name: e.target.value })}
                />
              )}
            </FormRow>
            <FormRow label="Short code" required>
              {(id) => (
                <Input
                  id={id}
                  maxLength={5}
                  value={f.code}
                  onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })}
                />
              )}
            </FormRow>
            <FormRow label="Contact email">
              {(id) => (
                <Input
                  id={id}
                  value={f.contact}
                  onChange={(e) => setF({ ...f, contact: e.target.value })}
                />
              )}
            </FormRow>
          </div>
          <DialogFooter>
            <Button
              disabled={!f.name.trim() || !f.code.trim()}
              onClick={() => {
                void runAction(
                  () => tenantsApi.create({ id: newId("T"), ...f, active: true }),
                  "Tenant added",
                  f.name,
                );
                setOpen(false);
                setF({ name: "", code: "", contact: "" });
              }}
            >
              Add tenant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const TenantsView = () => (
  <Resource keys={["tenants", "cis", "users", "incidents", "services"]} skeleton="cards">
    {(d) => <Tenants data={d} />}
  </Resource>
);

/* ── Security & Credentials ── */
const KINDS = ["SSH key", "SNMP community", "WMI account", "API token", "Agent token"] as const;
const randomSecret = () =>
  `demo-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
function Security({ data }: { data: Pick<Database, "credentials" | "scans"> }) {
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", kind: "SSH key", username: "" });
  const due = (c: Credential) =>
    daysUntil(addDays(new Date(c.rotatedAt), c.rotateEveryDays).toISOString());
  const late = data.credentials.filter((c) => due(c) < 0).length;
  const posture: [string, string][] = [
    ["Data at rest", "AES-256"],
    ["Data in transit", "TLS 1.3"],
    ["Password policy", "12+ characters"],
    ["Session timeout", "30 minutes"],
  ];
  return (
    <>
      <PageActions>
        <Button onClick={() => setOpen(true)}>
          <Plus />
          Add credential
        </Button>
      </PageActions>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {posture.map(([k, v]) => (
          <div key={k} className="glass p-4">
            <p className="text-sm text-muted-foreground">{k}</p>
            <p className="mt-1 flex items-center gap-2 font-medium">
              <ShieldCheck className="size-4 text-ok" />
              {v}
            </p>
          </div>
        ))}
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Security controls on this page are simulated. Demo secrets sit unencrypted in this browser,
        so do not enter real ones.
      </p>
      {late > 0 && (
        <p className="glass border-warn/40! p-3 text-sm text-warn">
          {late} {late === 1 ? "credential is" : "credentials are"} overdue for rotation.
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Credential vault</CardTitle>
          <CardDescription>
            Used by discovery scans. Secrets stay masked until you reveal them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.credentials.map((c) => {
            const d = due(c);
            const used = data.scans.filter((s) => s.credentialId === c.id).length;
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b py-3 last:border-0"
              >
                <div className="w-44">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.kind}, {c.username}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-xs text-ok">
                  <Lock className="size-3" />
                  Encrypted (simulated)
                </span>
                <code className="min-w-36 text-xs">
                  {shown === c.id ? c.secret : "••••••••••••"}
                </code>
                <span
                  className={cn(
                    "text-xs",
                    d < 0 ? "text-crit" : d < 14 ? "text-warn" : "text-muted-foreground",
                  )}
                >
                  {d < 0 ? `Rotation ${-d} days overdue` : `Rotate in ${d} days`}
                </span>
                <span className="ml-auto flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={shown === c.id ? "Hide secret" : "Reveal secret"}
                    onClick={() => setShown(shown === c.id ? null : c.id)}
                  >
                    {shown === c.id ? <EyeOff /> : <Eye />}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void runAction(
                        () =>
                          credentialsApi.update(c.id, {
                            secret: randomSecret(),
                            rotatedAt: nowIso(),
                          }),
                        "Secret rotated",
                        c.name,
                      )
                    }
                  >
                    <RotateCw />
                    Rotate
                  </Button>
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    disabled={used > 0}
                    title={`Delete ${c.name}?`}
                    text="This cannot be undone."
                    onConfirm={() =>
                      void runAction(
                        () => credentialsApi.remove(c.id),
                        "Credential deleted",
                        c.name,
                      )
                    }
                  >
                    {used > 0 ? `Used by ${used}` : "Delete"}
                  </ConfirmButton>
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add credential</DialogTitle>
            <DialogDescription>
              A fake secret is generated for you. Do not use real ones in this demo.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <FormRow label="Name" required>
              {(id) => (
                <Input
                  id={id}
                  value={f.name}
                  onChange={(e) => setF({ ...f, name: e.target.value })}
                />
              )}
            </FormRow>
            <FormRow label="Kind">
              {(id) => (
                <SimpleSelect
                  id={id}
                  value={f.kind}
                  onChange={(kind) => setF({ ...f, kind })}
                  options={toOptions(KINDS)}
                />
              )}
            </FormRow>
            <FormRow label="Username">
              {(id) => (
                <Input
                  id={id}
                  value={f.username}
                  onChange={(e) => setF({ ...f, username: e.target.value })}
                />
              )}
            </FormRow>
          </div>
          <DialogFooter>
            <Button
              disabled={!f.name.trim()}
              onClick={() => {
                void runAction(
                  () =>
                    credentialsApi.create({
                      id: newId("CR"),
                      name: f.name.trim(),
                      kind: f.kind as Credential["kind"],
                      username: f.username || "n/a",
                      secret: randomSecret(),
                      rotatedAt: nowIso(),
                      rotateEveryDays: 90,
                    }),
                  "Credential added",
                  f.name,
                );
                setOpen(false);
                setF({ ...f, name: "", username: "" });
              }}
            >
              Add credential
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const SecurityView = () => (
  <Resource keys={["credentials", "scans"]}>{(d) => <Security data={d} />}</Resource>
);

/* ── System Health (HA) ── */
function Health({ data }: { data: Pick<Database, "haNodes"> }) {
  const [phase, setPhase] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const primary = data.haNodes.find((n) => n.role === "Primary");
  const standby = data.haNodes.find((n) => n.role === "Standby");
  const down = data.haNodes.filter((n) => n.status !== "Healthy");
  const failover = async () => {
    if (!primary || !standby) return;
    setLog([]);
    const say = async (m: string, ms = 900) => {
      setPhase(m);
      setLog((l) => [...l, m]);
      await sleep(ms);
    };
    const ok = await runAction(
      async () => {
        await say(`${primary.name} stopped answering health checks`);
        await takeHaNodeOffline(primary.id);
        await say("Witness confirms quorum, 2 of 3 nodes");
        await swapHaRoles(primary.id, standby.id);
        await say(`${standby.name} is now primary`);
      },
      "Failover finished",
      `${standby.name} is serving traffic (simulated)`,
    );
    if (!ok) setLog((l) => [...l, "Failover stopped because of an error"]);
    setPhase(null);
  };
  return (
    <>
      <PageActions>
        <ConfirmButton
          disabled={phase !== null || down.length > 0}
          destructive={false}
          title="Start a failover drill?"
          text={`${primary?.name} goes offline and ${standby?.name} takes over. This is simulated.`}
          confirmLabel="Start failover"
          onConfirm={() => void failover()}
        >
          {phase ? <Loader2 className="animate-spin" /> : <Shuffle />}Simulate failover
        </ConfirmButton>
      </PageActions>
      <div
        className={cn(
          "glass flex items-center gap-3 p-4 text-sm",
          down.length && "border-warn/40!",
        )}
        role="status"
      >
        <StatusBadge value={down.length ? "Degraded" : "Healthy"} />
        <span>
          {phase ??
            (down.length
              ? `${down.map((n) => n.name).join(", ")} needs attention. The cluster has no spare node.`
              : "All nodes are healthy and replication is in sync.")}
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {data.haNodes.map((n) => (
          <Card key={n.id} className={cn(n.role === "Primary" && "border-primary/60!")}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                {n.name}
                <StatusBadge value={n.status} />
              </CardTitle>
              <CardDescription>
                {n.role} in {n.zone}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(
                [
                  ["CPU", n.cpu],
                  ["Memory", n.memory],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-muted-foreground">{k}</span>
                    <span className="tabular-nums">{v}%</span>
                  </div>
                  <Meter
                    label={`${n.name} ${k}`}
                    value={v}
                    tone={v > 85 ? "crit" : v > 70 ? "warn" : "primary"}
                  />
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Replication lag{" "}
                {n.role === "Primary"
                  ? "n/a"
                  : n.status === "Offline"
                    ? "unknown"
                    : `${n.lagMs} ms`}
              </p>
              {n.status !== "Healthy" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={phase !== null}
                  onClick={() =>
                    void runAction(
                      () =>
                        haNodesApi.update(n.id, {
                          status: "Healthy",
                          cpu: 14,
                          memory: 46,
                          lagMs: 22,
                        }),
                      "Node recovered",
                      n.name,
                    )
                  }
                >
                  <RotateCw />
                  Recover node
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {log.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Failover log</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-inside list-decimal space-y-1">
              {log.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </>
  );
}
export const HealthView = () => (
  <Resource keys={["haNodes"]} skeleton="cards">
    {(d) => <Health data={d} />}
  </Resource>
);
