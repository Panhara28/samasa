"use client";
import { ALL_TENANTS, canUseTenant } from "@/lib/tenancy";
import { BookmarkPlus, Bookmark, Download, Plus, Search, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import {
  ConfirmDialog,
  FacetFilter,
  FormRow,
  Meter,
  SimpleSelect,
  toOptions,
  UserName,
} from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { CI_FACETS, facetValue, useCiFilter, type CiFacet } from "@/hooks/use-ci-filter";
import { usePermissions } from "@/hooks/use-permissions";
import { useTenant } from "@/hooks/use-tenant";
import { runAction } from "@/lib/actions";
import { deleteCis, newId, savedViewsApi, updateCis } from "@/lib/api";
import { downloadCsv } from "@/lib/export";
import { fmtAgo, fmtDate } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";
import { CI_STATUSES, type CI, type Database } from "@/types";

const KEYS = ["cis", "ciTypes", "users", "tenants", "savedViews"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
const FACET_LABEL: Record<CiFacet, string> = {
  type: "Type",
  status: "Status",
  env: "Environment",
  owner: "Owner",
  location: "Location",
  tenant: "Tenant",
  source: "Source",
};

export function exportCis(rows: CI[], data: Pick<Data, "users" | "ciTypes">) {
  downloadCsv(
    "cmdb-export.csv",
    rows.map((c) => ({
      id: c.id,
      name: c.name,
      type: data.ciTypes.find((t) => t.id === c.typeId)?.name ?? c.typeId,
      status: c.status,
      environment: c.environment,
      owner: data.users.find((u) => u.id === c.ownerId)?.name ?? "",
      location: c.location,
      ipAddress: c.ipAddress,
      lifecycleStage: c.lifecycleStage,
      source: c.source,
      purchaseDate: c.purchaseDate?.slice(0, 10) ?? "",
      warrantyExpiry: c.warrantyExpiry?.slice(0, 10) ?? "",
      completeness: c.completenessScore,
    })),
  );
}

function Explorer({ data }: { data: Data }) {
  const t = useT();
  const router = useRouter();
  const setUi = useUi((s) => s.set);
  const { canAny, canCi } = usePermissions();
  const { url, visible, rows, hasFilters } = useCiFilter(data);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState("");
  const userId = useSession((s) => s.userId);
  const { active, everyTenant, forNew } = useTenant();
  // A view goes to the tenant picked in the header. Only users of every tenant, with "All tenants"
  // picked, save one for every tenant.
  const viewTenant = everyTenant && active === ALL_TENANTS ? undefined : forNew;
  const viewTenantName = data.tenants.find((x) => x.id === viewTenant)?.name;
  const [removing, setRemoving] = useState<{ rows: CI[]; clear: () => void } | null>(null);
  const typeOf = useMemo(() => new Map(data.ciTypes.map((x) => [x.id, x])), [data.ciTypes]);

  const columns = useMemo<Column<CI>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        value: (c) => c.name,
        cell: (c) => (
          <span className="flex items-center gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg border bg-muted/50">
              <Icon name={typeOf.get(c.typeId)?.icon ?? "box"} className="size-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block font-mono text-[11px] text-muted-foreground">{c.id}</span>
            </span>
          </span>
        ),
      },
      { id: "type", header: "Type", value: (c) => typeOf.get(c.typeId)?.name ?? c.typeId },
      {
        id: "status",
        header: "Status",
        value: (c) => c.status,
        cell: (c) => <StatusBadge value={c.status} />,
      },
      { id: "environment", header: "Environment", value: (c) => c.environment },
      {
        id: "owner",
        header: "Owner",
        value: (c) => data.users.find((u) => u.id === c.ownerId)?.name ?? "",
        cell: (c) => <UserName id={c.ownerId} />,
      },
      {
        id: "ip",
        header: "IP address",
        value: (c) => c.ipAddress,
        cell: (c) => <span className="font-mono text-xs">{c.ipAddress || "–"}</span>,
      },
      { id: "location", header: "Location", value: (c) => c.location || "–" },
      {
        id: "health",
        header: "Health",
        value: (c) => c.health,
        cell: (c) => <StatusBadge value={c.health} />,
        hidden: true,
      },
      { id: "source", header: "Source", value: (c) => c.source, hidden: true },
      {
        id: "tenant",
        header: "Tenant",
        value: (c) => data.tenants.find((x) => x.id === c.tenantId)?.name ?? "",
        hidden: true,
      },
      { id: "stage", header: "Lifecycle stage", value: (c) => c.lifecycleStage, hidden: true },
      {
        id: "warranty",
        header: "Warranty expiry",
        value: (c) => c.warrantyExpiry ?? "",
        cell: (c) => fmtDate(c.warrantyExpiry),
        hidden: true,
      },
      {
        id: "lastSeen",
        header: "Last seen",
        value: (c) => c.lastSeen,
        cell: (c) => fmtAgo(c.lastSeen),
        hidden: true,
      },
      {
        id: "quality",
        header: "Completeness",
        value: (c) => c.completenessScore,
        cell: (c) => (
          <span className="flex w-24 items-center gap-2">
            <Meter
              label="Completeness"
              value={c.completenessScore}
              tone={c.completenessScore >= 90 ? "ok" : c.completenessScore >= 75 ? "warn" : "crit"}
            />
            <span className="text-xs tabular-nums">{c.completenessScore}%</span>
          </span>
        ),
      },
    ],
    [data, typeOf],
  );

  const facetOptions = useMemo(() => {
    const label = (f: CiFacet, v: string) =>
      v === "none"
        ? f === "owner"
          ? "Unassigned"
          : "Not set"
        : f === "type"
          ? (typeOf.get(v)?.name ?? v)
          : f === "owner"
            ? (data.users.find((u) => u.id === v)?.name ?? v)
            : f === "tenant"
              ? (data.tenants.find((x) => x.id === v)?.name ?? v)
              : v;
    return Object.fromEntries(
      CI_FACETS.map((f) => {
        const counts = new Map<string, number>();
        for (const c of visible)
          counts.set(facetValue(c, f), (counts.get(facetValue(c, f)) ?? 0) + 1);
        return [
          f,
          [...counts]
            .map(([value, count]) => ({ value, label: label(f, value), count }))
            .sort((a, b) => b.count - a.count),
        ];
      }),
    ) as Record<CiFacet, { value: string; label: string; count: number }[]>;
  }, [visible, data, typeOf]);
  const clearAll = () =>
    url.set({ q: null, ...Object.fromEntries(CI_FACETS.map((f) => [f, null])) });
  const editable = (list: CI[]) => list.filter((c) => canCi("edit", c));

  return (
    <>
      <PageActions>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            <Bookmark />
            Saved views
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Open a view</DropdownMenuLabel>
              {data.savedViews.map((v) => (
                <DropdownMenuItem
                  key={v.id}
                  onClick={() => {
                    clearAll();
                    url.set(Object.fromEntries(new URLSearchParams(v.query)));
                  }}
                >
                  <Bookmark />
                  {v.name}
                </DropdownMenuItem>
              ))}
              {!data.savedViews.length && (
                <DropdownMenuItem disabled>No saved views yet</DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!hasFilters} onClick={() => setSaving(true)}>
              <BookmarkPlus />
              Save current filters
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          onClick={() =>
            void runAction(async () => exportCis(rows, data), `Exported ${rows.length} CIs to CSV`)
          }
        >
          <Download />
          {t("Export")}
        </Button>
        {canAny("create") && (
          <Button onClick={() => setUi({ ciForm: "new" })}>
            <Plus />
            {t("Add CI")}
          </Button>
        )}
      </PageActions>
      <DataTable
        rows={rows}
        columns={columns}
        onRowClick={(c) => router.push(`/cis/${c.id}`)}
        toolbar={
          <>
            <div className="relative w-full sm:w-64">
              <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search CIs"
                placeholder="Name, IP, owner, attribute…"
                className="pl-8"
                value={url.get("q")}
                onChange={(e) => url.set({ q: e.target.value })}
              />
            </div>
            {CI_FACETS.map((f) => (
              <FacetFilter
                key={f}
                label={FACET_LABEL[f]}
                options={facetOptions[f]}
                selected={url.list(f)}
                onChange={(v) => url.set({ [f]: v.join(",") })}
              />
            ))}
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearAll}>
                <X />
                Clear all
              </Button>
            )}
          </>
        }
        empty={
          <EmptyState
            title={hasFilters ? "No CIs match these filters" : "No CIs yet"}
            text={
              hasFilters
                ? "Remove a filter or search for something else."
                : "Add one by hand, or import a spreadsheet."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={clearAll}>
                  Clear filters
                </Button>
              ) : canAny("create") ? (
                <Button onClick={() => setUi({ ciForm: "new" })}>{t("Add CI")}</Button>
              ) : undefined
            }
          />
        }
        bulkActions={
          canAny("edit")
            ? (sel, clear) => {
                const ok = editable(sel);
                const blocked = sel.length - ok.length;
                return (
                  <>
                    <SimpleSelect
                      label="Change status"
                      placeholder="Change status"
                      className="w-40"
                      value=""
                      disabled={!ok.length}
                      options={toOptions(CI_STATUSES)}
                      onChange={(v) =>
                        void runAction(
                          () =>
                            updateCis(
                              ok.map((c) => c.id),
                              { status: v as CI["status"] },
                            ),
                          `Status set to ${v} on ${ok.length} CIs`,
                        ).then((done) => done && clear())
                      }
                    />
                    <SimpleSelect
                      label="Assign owner"
                      placeholder="Assign owner"
                      className="w-40"
                      value=""
                      disabled={!ok.length}
                      options={data.users
                        .filter((u) => u.active && ok.every((c) => canUseTenant(u, c.tenantId)))
                        .map((u) => ({ value: u.id, label: u.name }))}
                      onChange={(v) =>
                        void runAction(
                          () =>
                            updateCis(
                              ok.map((c) => c.id),
                              { ownerId: v },
                            ),
                          `Owner assigned on ${ok.length} CIs`,
                        ).then((done) => done && clear())
                      }
                    />
                    {canAny("delete") && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          setRemoving({ rows: sel.filter((c) => canCi("delete", c)), clear })
                        }
                      >
                        <Trash2 />
                        {t("Delete")}
                      </Button>
                    )}
                    {blocked > 0 && (
                      <span className="text-xs text-warn">
                        {blocked} not editable with your role
                      </span>
                    )}
                  </>
                );
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title={`Delete ${removing?.rows.length ?? 0} CIs?`}
        text="Their relationships are removed too. You can undo this for 20 seconds. The audit trail keeps a record of the deletion."
        onConfirm={() => {
          const r = removing;
          if (r)
            void runAction(
              () => deleteCis(r.rows.map((c) => c.id)),
              `Deleted ${r.rows.length} ${r.rows.length === 1 ? "CI" : "CIs"}`,
              undefined,
              { run: (restore) => restore(), success: "CIs restored with their links" },
            ).then((ok) => ok && r.clear());
        }}
      />
      <Dialog open={saving} onOpenChange={setSaving}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save this view</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                () =>
                  savedViewsApi.create({
                    id: newId("SV"),
                    name: viewName.trim(),
                    query: url.query,
                    ownerId: userId,
                    tenantId: viewTenant,
                  }),
                "View saved",
                viewName,
              );
              setSaving(false);
              setViewName("");
            }}
          >
            <FormRow label="View name" required>
              {(id) => (
                <Input
                  id={id}
                  autoFocus
                  value={viewName}
                  onChange={(e) => setViewName(e.target.value)}
                />
              )}
            </FormRow>
            <p className="mt-2 text-sm text-muted-foreground">
              {viewTenant === undefined
                ? t("Everyone in every tenant will see this view.")
                : `${t("People in this tenant will see this view:")} ${viewTenantName ?? viewTenant}`}
            </p>
            <DialogFooter className="mt-4">
              <Button type="submit" disabled={!viewName.trim()}>
                Save view
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const CiExplorerView = () => (
  <Resource keys={KEYS}>{(data) => <Explorer data={data} />}</Resource>
);
