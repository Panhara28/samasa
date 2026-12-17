"use client";
import { Copy, KeyRound, Loader2, Play, RefreshCw, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { ConfirmButton, FormRow, SimpleSelect, toOptions } from "@/components/cmdb/controls";
import { Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import {
  apiKeysApi,
  getDb,
  integrationsApi,
  mutate,
  newId,
  nowIso,
  sleep,
  usersApi,
} from "@/lib/api";
import { fmtAgo, fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database, Integration, MonitorHealth } from "@/types";

const KEYS = ["integrations", "apiKeys", "users", "roles", "cis"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const GROUPS = [
  "API",
  "Directory",
  "Monitoring",
  "Virtualization & Cloud",
  "Notifications",
] as const;

/** Simulated sync. Monitoring connectors also refresh the health shown on CIs. */
const sync = (i: Integration) =>
  mutate((db) => {
    const integrations = db.integrations.map((x) =>
      x.id === i.id
        ? {
            ...x,
            lastSync: nowIso(),
            synced:
              i.group === "Directory"
                ? db.users.filter((u) => u.source === "LDAP").length
                : x.synced + 1,
          }
        : x,
    );
    if (i.group !== "Monitoring") return { integrations };
    const roll = (): MonitorHealth => {
      const n = Math.random();
      return n < 0.04 ? "critical" : n < 0.13 ? "warning" : "ok";
    };
    return {
      integrations,
      cis: db.cis.map((c) =>
        c.status === "Active" && Math.random() < 0.3 ? { ...c, health: roll() } : c,
      ),
    };
  });

function IntegrationCard({ i, onConnect }: { i: Integration; onConnect: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string, text?: string) => {
    setBusy(true);
    await sleep(700);
    await runAction(fn, msg, text);
    setBusy(false);
  };
  return (
    <article className="glass flex flex-col gap-3 p-4 text-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-muted/50">
          <Icon name={i.icon} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-medium">
            {i.name}
            <span className="shrink-0 font-mono text-[10px] font-normal whitespace-nowrap text-muted-foreground">
              {i.req} [{i.priority}]
            </span>
          </h3>
          <p className="text-xs text-muted-foreground">{i.description}</p>
        </div>
        <StatusBadge value={i.connected ? "Connected" : "Disconnected"} />
      </div>
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate font-mono">{i.endpoint}</span>
        <span className="shrink-0">
          {i.connected ? `Synced ${fmtAgo(i.lastSync)}` : "Never synced"}
        </span>
      </div>
      <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
        {i.connected ? (
          <>
            {i.group === "Notifications" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => sync(i),
                    "Test message sent (simulated)",
                    `${i.name}: ${i.endpoint}`,
                  )
                }
              >
                {busy ? <Loader2 className="animate-spin" /> : <Send />}Send test
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => sync(i),
                    `${i.name} synced`,
                    i.group === "Monitoring" ? "CI health badges were refreshed." : undefined,
                  )
                }
              >
                {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}Sync now
              </Button>
            )}
            <ConfirmButton
              size="sm"
              variant="ghost"
              title={`Disconnect ${i.name}?`}
              text="Syncing stops. Data already in the CMDB stays."
              confirmLabel="Disconnect"
              onConfirm={() =>
                void runAction(
                  () => integrationsApi.update(i.id, { connected: false, lastSync: null }),
                  `${i.name} disconnected`,
                )
              }
            >
              Disconnect
            </ConfirmButton>
          </>
        ) : (
          <Button size="sm" onClick={onConnect}>
            Connect
          </Button>
        )}
      </div>
    </article>
  );
}

const ENDPOINTS = [
  { method: "GET", path: "/cis", text: "List CIs, with limit and type filters" },
  { method: "GET", path: "/cis/{id}", text: "Get one CI" },
  { method: "GET", path: "/relationships", text: "List relationships" },
  { method: "GET", path: "/incidents", text: "List incidents" },
  { method: "POST", path: "/cis", text: "Create a CI (validates only, nothing is saved)" },
] as const;
function ApiDocs() {
  const [n, setN] = useState(0);
  const [param, setParam] = useState("CI-0010");
  const [limit, setLimit] = useState("2");
  const [body, setBody] = useState('{\n  "name": "api-demo-01",\n  "typeId": "server"\n}');
  const [res, setRes] = useState<{ code: number; ms: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const e = ENDPOINTS[n];
  const send = async () => {
    setBusy(true);
    const t = performance.now();
    await sleep(250 + Math.random() * 300);
    const db = getDb();
    const take = Math.max(1, Math.min(20, Number(limit) || 2));
    let code = 200;
    let out: unknown;
    if (e.method === "POST") {
      try {
        const v: unknown = JSON.parse(body);
        const ok =
          typeof v === "object" &&
          v !== null &&
          "name" in v &&
          "typeId" in v &&
          db.ciTypes.some((x) => x.id === v.typeId);
        code = ok ? 201 : 422;
        out = ok ? { id: "CI-DRYRUN", ...v } : { error: "name and a valid typeId are required" };
      } catch {
        code = 400;
        out = { error: "Body is not valid JSON" };
      }
    } else if (e.path === "/cis/{id}") {
      const ci = db.cis.find((c) => c.id === param.trim());
      code = ci ? 200 : 404;
      out = ci ?? { error: "CI not found" };
    } else {
      const rows =
        e.path === "/cis" ? db.cis : e.path === "/relationships" ? db.relationships : db.incidents;
      out = { total: rows.length, items: rows.slice(0, take) };
    }
    setRes({ code, ms: Math.round(performance.now() - t), body: JSON.stringify(out, null, 2) });
    setBusy(false);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr] lg:items-start">
      <nav aria-label="Endpoints" className="glass flex flex-col gap-1 p-2 text-sm">
        {ENDPOINTS.map((x, i) => (
          <button
            key={x.method + x.path}
            type="button"
            aria-current={n === i}
            onClick={() => {
              setN(i);
              setRes(null);
            }}
            className={cn(
              "rounded-lg border border-transparent p-2.5 text-left hover:bg-muted focus-visible:outline-2",
              n === i && "border-border bg-muted",
            )}
          >
            <span className="flex gap-2 font-mono text-xs">
              <span className={x.method === "GET" ? "text-ok" : "text-warn"}>{x.method}</span>
              /api/v1{x.path}
            </span>
            <span className="text-xs text-muted-foreground">{x.text}</span>
          </button>
        ))}
      </nav>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="font-mono text-sm">
            {e.method} /api/v1{e.path}
          </CardTitle>
          <CardDescription>
            Try it. Responses come from the demo data in your browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {e.path === "/cis/{id}" && (
            <FormRow label="id">
              {(id) => (
                <Input
                  id={id}
                  value={param}
                  onChange={(x) => setParam(x.target.value)}
                  className="max-w-xs font-mono"
                />
              )}
            </FormRow>
          )}
          {e.method === "GET" && e.path !== "/cis/{id}" && (
            <FormRow label="limit">
              {(id) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  value={limit}
                  onChange={(x) => setLimit(x.target.value)}
                  className="max-w-24 font-mono"
                />
              )}
            </FormRow>
          )}
          {e.method === "POST" && (
            <FormRow label="Request body">
              {(id) => (
                <textarea
                  id={id}
                  rows={5}
                  value={body}
                  onChange={(x) => setBody(x.target.value)}
                  className="rounded-lg border bg-muted/30 p-3 font-mono text-xs focus-visible:outline-2"
                />
              )}
            </FormRow>
          )}
          <Button className="w-fit" disabled={busy} onClick={() => void send()}>
            {busy ? <Loader2 className="animate-spin" /> : <Play />}Send request
          </Button>
          {res && (
            <div role="status">
              <p className="mb-2 text-xs">
                <span className={res.code < 300 ? "text-ok" : "text-crit"}>{res.code}</span>{" "}
                <span className="text-muted-foreground">in {res.ms} ms</span>
              </p>
              <pre className="max-h-96 overflow-auto rounded-xl border bg-muted/30 p-3 font-mono text-xs">
                {res.body}
              </pre>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Integrations({ data }: { data: Data }) {
  const url = useUrlState();
  const [target, setTarget] = useState<Integration | null>(null);
  const [endpoint, setEndpoint] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState({ name: "", scope: "read" });
  const connect = async () => {
    if (!target) return;
    setBusy(true);
    await sleep(900);
    if (
      await runAction(
        () => integrationsApi.update(target.id, { connected: true, endpoint, lastSync: nowIso() }),
        `${target.name} connected`,
      )
    )
      setTarget(null);
    setBusy(false);
  };
  const generate = () => {
    const token = `cmdb_demo_${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
    void runAction(
      () =>
        apiKeysApi.create({
          id: newId("KEY"),
          name: key.name.trim(),
          token,
          scope: key.scope as "read" | "read/write",
          createdAt: nowIso(),
        }),
      "Demo API key created",
      "It does not grant access to anything real.",
    );
    setKey({ ...key, name: "" });
  };
  return (
    <Tabs
      value={url.get("tab", "connectors")}
      onValueChange={(v) => url.set({ tab: String(v) })}
      className="gap-4"
    >
      <div className="overflow-x-auto [scrollbar-width:none]">
        <TabsList>
          <TabsTrigger value="connectors" className="px-3">
            Connectors
          </TabsTrigger>
          <TabsTrigger value="keys" className="px-3">
            API keys
          </TabsTrigger>
          <TabsTrigger value="docs" className="px-3">
            API docs
          </TabsTrigger>
          <TabsTrigger value="mapping" className="px-3">
            Directory mapping
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="connectors" className="flex flex-col gap-6">
        {GROUPS.map((g) => (
          <section key={g}>
            <h2 className="mb-2 px-1 text-sm font-medium">{g}</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {data.integrations
                .filter((i) => i.group === g)
                .map((i) => (
                  <IntegrationCard
                    key={i.id}
                    i={i}
                    onConnect={() => {
                      setTarget(i);
                      setEndpoint(i.endpoint);
                    }}
                  />
                ))}
            </div>
          </section>
        ))}
      </TabsContent>
      <TabsContent value="keys" className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Generate a key</CardTitle>
            <CardDescription>
              Demo keys only. They are created in your browser and unlock nothing.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (key.name.trim()) generate();
              }}
            >
              <FormRow label="Key name" className="w-full sm:w-64">
                {(id) => (
                  <Input
                    id={id}
                    value={key.name}
                    onChange={(e) => setKey({ ...key, name: e.target.value })}
                    placeholder="Backup script"
                  />
                )}
              </FormRow>
              <FormRow label="Scope" className="w-36">
                {(id) => (
                  <SimpleSelect
                    id={id}
                    value={key.scope}
                    onChange={(scope) => setKey({ ...key, scope })}
                    options={toOptions(["read", "read/write"])}
                  />
                )}
              </FormRow>
              <Button type="submit" disabled={!key.name.trim()}>
                <KeyRound />
                Generate key
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            {data.apiKeys.map((k) => (
              <div
                key={k.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2.5 last:border-0"
              >
                <span className="w-40 font-medium">{k.name}</span>
                <code className="text-xs text-muted-foreground">
                  {k.token.slice(0, 14)}••••{k.token.slice(-4)}
                </code>
                <span className="text-xs">{k.scope}</span>
                <span className="text-xs text-muted-foreground">{fmtDate(k.createdAt)}</span>
                <span className="ml-auto flex">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Copy ${k.name}`}
                    onClick={() =>
                      void navigator.clipboard.writeText(k.token).then(
                        () => toast.success("Key copied"),
                        () => toast.error("Clipboard is blocked by the browser"),
                      )
                    }
                  >
                    <Copy />
                  </Button>
                  <ConfirmButton
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Revoke ${k.name}`}
                    title={`Revoke ${k.name}?`}
                    text="Anything using this key stops working."
                    confirmLabel="Revoke"
                    onConfirm={() =>
                      void runAction(() => apiKeysApi.remove(k.id), "Key revoked", k.name)
                    }
                  >
                    <Trash2 />
                  </ConfirmButton>
                </span>
              </div>
            ))}
            {!data.apiKeys.length && <p className="text-muted-foreground">No keys yet.</p>}
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="docs">
        <ApiDocs />
      </TabsContent>
      <TabsContent value="mapping">
        <Card>
          <CardHeader>
            <CardTitle>Directory users</CardTitle>
            <CardDescription>Users synced from LDAP and the role each one gets.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.users
              .filter((u) => u.source === "LDAP")
              .map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2 last:border-0"
                >
                  <span className="w-40 font-medium">{u.name}</span>
                  <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    CN={u.name},OU={u.team},DC=example,DC=com
                  </code>
                  <SimpleSelect
                    label={`Role for ${u.name}`}
                    className="w-40"
                    value={u.roleId}
                    onChange={(roleId) =>
                      void runAction(
                        () => usersApi.update(u.id, { roleId }),
                        "Role mapping saved",
                        u.name,
                      )
                    }
                    options={data.roles.map((r) => ({ value: r.id, label: r.name }))}
                  />
                </div>
              ))}
          </CardContent>
        </Card>
      </TabsContent>
      <Dialog
        open={target !== null}
        onOpenChange={(o) => {
          if (!o) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect {target?.name}</DialogTitle>
            <DialogDescription>
              Simulated. No connection is made and no password is needed.
            </DialogDescription>
          </DialogHeader>
          <FormRow label="Endpoint">
            {(id) => (
              <Input id={id} value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
            )}
          </FormRow>
          <DialogFooter>
            <Button disabled={busy || !endpoint.trim()} onClick={() => void connect()}>
              {busy && <Loader2 className="animate-spin" />}Connect
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
export const IntegrationsView = () => (
  <Resource keys={KEYS} skeleton="cards">
    {(data) => <Integrations data={data} />}
  </Resource>
);
