"use client";
import { Plus, UserCog } from "lucide-react";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { FormRow, SimpleSelect, toOptions } from "@/components/cmdb/controls";
import { DataTable } from "@/components/cmdb/data-table";
import { Resource } from "@/components/cmdb/states";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { newId, rolesApi, usersApi } from "@/lib/api";
import { fmtAgo, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { usePermissions } from "@/hooks/use-permissions";
import { useTenant } from "@/hooks/use-tenant";
import { ALL_TENANTS } from "@/lib/tenancy";
import { formulaOnlyPerson } from "@/lib/validation";
import { CAPABILITIES, type CrudAction, type Database, type User } from "@/types";

const KEYS = ["users", "roles", "ciTypes", "tenants"] as const;
const ACTIONS: CrudAction[] = ["view", "create", "edit", "delete"];
const CAP_TEXT = {
  discovery: "Run discovery and reconciliation",
  tickets: "Create and edit tickets",
  approve: "Approve changes and workflows",
  reports: "Open reports",
  admin: "Administer the system",
  governance: "Edit governance records",
};

function Users({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const me = useSession((s) => s.userId);
  const set = useSession((s) => s.set);
  const [adding, setAdding] = useState(false);
  const { user: actor } = usePermissions();
  const { options: myTenants, forNew } = useTenant();
  // Only someone who works in every tenant can give a user every tenant.
  const tenantChoices = [
    ...(actor.allTenants ? [{ value: ALL_TENANTS, label: "All tenants" }] : []),
    ...myTenants.map((x) => ({ value: x.id, label: x.name })),
  ];
  const toTenants = (v: string): Pick<User, "allTenants" | "tenantIds"> =>
    v === ALL_TENANTS ? { allTenants: true, tenantIds: [] } : { allTenants: false, tenantIds: [v] };
  const tenantLabel = (u: User) =>
    u.allTenants
      ? "All tenants"
      : u.tenantIds.map((id) => data.tenants.find((x) => x.id === id)?.name ?? id).join(", ") ||
        "No tenant";
  // An empty tenant means "the header's default", read when the user is saved.
  const blank = { name: "", email: "", roleId: "readonly", team: "", tenant: "" };
  const [f, setF] = useState(blank);
  const role = data.roles.find((r) => r.id === url.get("role")) ?? data.roles[0];
  const locked = role.id === "admin";
  const emailValid = /^\S+@\S+\.\S+$/.test(f.email) && !data.users.some((u) => u.email === f.email);
  // Name and email can't both look like formulas: exported files couldn't name this person.
  const formulaOnly = formulaOnlyPerson({ name: f.name.trim(), email: f.email });
  const emailOk = emailValid && !formulaOnly;
  const toggle = (typeId: string, a: CrudAction, v: boolean) => {
    const cur = role.permissions[typeId] ?? {
      view: false,
      create: false,
      edit: false,
      delete: false,
    };
    const next = { ...cur, [a]: v };
    if (a === "view" && !v) Object.assign(next, { create: false, edit: false, delete: false });
    if (a !== "view" && v) next.view = true;
    void runAction(
      () => rolesApi.update(role.id, { permissions: { ...role.permissions, [typeId]: next } }),
      "Permission saved",
      `${role.name}: ${humanize(a)} ${data.ciTypes.find((t) => t.id === typeId)?.name}`,
    );
  };
  const create = () => {
    const u: User = {
      id: newId("U"),
      name: f.name.trim(),
      email: f.email,
      roleId: f.roleId,
      team: f.team || "General",
      active: true,
      source: "Local",
      lastLogin: null,
      ...toTenants(f.tenant || forNew),
    };
    void runAction(() => usersApi.create(u), "User added", u.name);
    setAdding(false);
    setF(blank);
  };
  return (
    <>
      <PageActions>
        <Button onClick={() => setAdding(true)}>
          <Plus />
          Add user
        </Button>
      </PageActions>
      <Tabs
        value={url.get("tab", "users")}
        onValueChange={(v) => url.set({ tab: String(v) })}
        className="gap-4"
      >
        <TabsList>
          <TabsTrigger value="users" className="px-4">
            Users
          </TabsTrigger>
          <TabsTrigger value="roles" className="px-4">
            Roles and permissions
          </TabsTrigger>
        </TabsList>
        <TabsContent value="users">
          <DataTable
            rows={data.users}
            pageSize={15}
            columns={[
              {
                id: "name",
                header: "Name",
                value: (u) => u.name,
                cell: (u) => (
                  <span>
                    <span className="block font-medium">
                      {u.name}
                      {u.id === me && (
                        <span className="ml-2 text-xs font-normal text-(--link)">You</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">{u.email}</span>
                  </span>
                ),
              },
              {
                id: "role",
                header: "Role",
                value: (u) => u.roleId,
                cell: (u) => (
                  <SimpleSelect
                    label={`Role of ${u.name}`}
                    className="w-36"
                    disabled={u.id === me}
                    value={u.roleId}
                    onChange={(roleId) =>
                      void runAction(
                        () => usersApi.update(u.id, { roleId }),
                        "Role changed",
                        u.name,
                      )
                    }
                    options={data.roles.map((r) => ({ value: r.id, label: r.name }))}
                  />
                ),
              },
              {
                id: "tenants",
                header: "Tenants",
                value: tenantLabel,
                cell: (u) =>
                  u.tenantIds.length > 1 ||
                  u.tenantIds.some((id) => !myTenants.some((x) => x.id === id)) ||
                  (u.allTenants && !actor.allTenants) ? (
                    tenantLabel(u)
                  ) : (
                    <SimpleSelect
                      label={`Tenants of ${u.name}`}
                      className="w-44"
                      disabled={u.id === me}
                      value={u.allTenants ? ALL_TENANTS : (u.tenantIds[0] ?? "")}
                      onChange={(v) =>
                        void runAction(
                          () => usersApi.update(u.id, toTenants(v)),
                          "Tenants changed",
                          u.name,
                        )
                      }
                      options={tenantChoices}
                    />
                  ),
              },
              { id: "team", header: "Team", value: (u) => u.team },
              { id: "source", header: "Source", value: (u) => u.source },
              {
                id: "login",
                header: "Last login",
                value: (u) => u.lastLogin ?? "",
                cell: (u) => fmtAgo(u.lastLogin),
              },
              {
                id: "active",
                header: "Active",
                value: (u) => (u.active ? 1 : 0),
                cell: (u) => (
                  <Switch
                    aria-label={`${u.name} active`}
                    disabled={u.id === me}
                    checked={u.active}
                    onCheckedChange={(v) =>
                      void runAction(
                        () => usersApi.update(u.id, { active: v }),
                        v ? "User activated" : "User deactivated",
                        u.name,
                      )
                    }
                  />
                ),
              },
            ]}
          />
        </TabsContent>
        <TabsContent value="roles" className="grid gap-4 lg:grid-cols-[16rem_1fr] lg:items-start">
          <nav aria-label="Roles" className="glass flex flex-col gap-1 p-2">
            {data.roles.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-current={r.id === role.id}
                onClick={() => url.set({ role: r.id })}
                className={cn(
                  "rounded-lg border border-transparent p-2.5 text-left hover:bg-muted focus-visible:outline-2",
                  r.id === role.id && "border-border bg-muted",
                )}
              >
                <span className="flex justify-between font-medium">
                  {r.name}
                  <span className="text-muted-foreground tabular-nums">
                    {data.users.filter((u) => u.roleId === r.id).length}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">{r.description}</span>
              </button>
            ))}
          </nav>
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>{role.name}</CardTitle>
              <CardDescription>
                {locked
                  ? "Admin always has full access, so it cannot be locked out."
                  : role.ownOnly
                    ? "Edit applies only to CIs this person owns."
                    : "Changes apply right away."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <Button
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => {
                  const u = data.users.find((x) => x.roleId === role.id && x.active);
                  if (u) set({ userId: u.id });
                }}
                disabled={!data.users.some((x) => x.roleId === role.id && x.active)}
              >
                <UserCog />
                Try this role
              </Button>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>CI type</TableHead>
                    {ACTIONS.map((a) => (
                      <TableHead key={a} className="text-center">
                        {humanize(a)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.ciTypes.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <Icon name={t.icon} className="size-4 text-muted-foreground" />
                          {t.name}
                        </span>
                      </TableCell>
                      {ACTIONS.map((a) => (
                        <TableCell key={a} className="text-center">
                          <Checkbox
                            aria-label={`${role.name} can ${a} ${t.name}`}
                            className="mx-auto"
                            disabled={locked}
                            checked={role.permissions[t.id]?.[a] ?? false}
                            onCheckedChange={(v) => toggle(t.id, a, Boolean(v))}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div>
                <p className="mb-2 font-medium">Other abilities</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CAPABILITIES.map((c) => (
                    <label
                      key={c}
                      className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                    >
                      {CAP_TEXT[c]}
                      <Switch
                        disabled={locked}
                        checked={role.capabilities[c]}
                        onCheckedChange={(v) =>
                          void runAction(
                            () =>
                              rolesApi.update(role.id, {
                                capabilities: { ...role.capabilities, [c]: v },
                              }),
                            "Ability saved",
                            role.name,
                          )
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add user</DialogTitle>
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
            <FormRow
              label="Email"
              required
              error={
                f.email && !emailValid
                  ? "Enter a valid email that is not in use"
                  : formulaOnly
                    ? "The name or the email must not start with = + - or @"
                    : ""
              }
            >
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                  placeholder="name@example.com"
                />
              )}
            </FormRow>
            <FormRow label="Role">
              {(id) => (
                <SimpleSelect
                  id={id}
                  value={f.roleId}
                  onChange={(roleId) => setF({ ...f, roleId })}
                  options={data.roles.map((r) => ({ value: r.id, label: r.name }))}
                />
              )}
            </FormRow>
            <FormRow label="Tenants">
              {(id) => (
                <SimpleSelect
                  id={id}
                  value={f.tenant || forNew}
                  onChange={(tenant) => setF({ ...f, tenant })}
                  options={tenantChoices}
                />
              )}
            </FormRow>
            <FormRow label="Team">
              {(id) => (
                <SimpleSelect
                  id={id}
                  value={f.team}
                  onChange={(team) => setF({ ...f, team })}
                  options={toOptions([
                    ...new Set([
                      ...data.users.map((u) => u.team),
                      "Infrastructure",
                      "Network",
                      "Applications",
                      "Service Desk",
                      "Governance",
                    ]),
                  ])}
                />
              )}
            </FormRow>
          </div>
          <DialogFooter>
            <Button disabled={!f.name.trim() || !emailOk} onClick={create}>
              Add user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const UsersView = () => <Resource keys={KEYS}>{(data) => <Users data={data} />}</Resource>;
