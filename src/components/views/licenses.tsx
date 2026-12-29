"use client";
import { useTenant } from "@/hooks/use-tenant";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { DateField } from "@/components/cmdb/ci-form";
import {
  CiPicker,
  ConfirmButton,
  FacetFilter,
  FormRow,
  Meter,
  SimpleSelect,
  Stat,
  toOptions,
} from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { Resource } from "@/components/cmdb/states";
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
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { canOnLicense } from "@/lib/rbac";
import { licensesApi, newId } from "@/lib/api";
import { daysUntil, fmtDate, fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database, License } from "@/types";

function LicenseForm({
  row,
  cis,
  onClose,
}: {
  row?: License;
  cis: Database["cis"];
  onClose: () => void;
}) {
  const { forNew: forNewTenant } = useTenant();
  const { user, role } = usePermissions();
  const [f, setF] = useState({
    name: row?.name ?? "",
    vendor: row?.vendor ?? "",
    kind: row?.kind ?? "License",
    seatsTotal: String(row?.seatsTotal ?? 50),
    seatsUsed: String(row?.seatsUsed ?? 0),
    costPerYear: String(row?.costPerYear ?? 0),
    expiry: row?.expiry.slice(0, 10) ?? "",
    ciIds: row?.ciIds ?? [],
  });
  const nums = [f.seatsTotal, f.seatsUsed, f.costPerYear].map(Number);
  // A role limited to its own CIs may only save a license that covers CIs it owns, and only those.
  const covers = canOnLicense({ user, role }, "edit", { ciIds: f.ciIds }, cis);
  const ok =
    f.name.trim() &&
    f.vendor.trim() &&
    f.expiry &&
    nums.every((n) => Number.isFinite(n) && n >= 0) &&
    covers;
  const save = () => {
    const v: License = {
      id: row?.id ?? newId("LIC"),
      name: f.name.trim(),
      vendor: f.vendor.trim(),
      kind: f.kind as License["kind"],
      seatsTotal: nums[0],
      seatsUsed: nums[1],
      costPerYear: nums[2],
      expiry: new Date(f.expiry).toISOString(),
      ciIds: f.ciIds,
      tenantId: row?.tenantId ?? forNewTenant,
    };
    void runAction(
      () => (row ? licensesApi.update(row.id, v) : licensesApi.create(v)),
      row ? "Saved" : "Added",
      v.name,
    );
    onClose();
  };
  const text = (
    k: "name" | "vendor" | "seatsTotal" | "seatsUsed" | "costPerYear",
    label: string,
  ) => (
    <FormRow label={label} required={k === "name" || k === "vendor"}>
      {(id) => (
        <Input
          id={id}
          inputMode={k === "name" || k === "vendor" ? undefined : "numeric"}
          value={f[k]}
          onChange={(e) => setF({ ...f, [k]: e.target.value })}
        />
      )}
    </FormRow>
  );
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add license or contract"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Name")}
          {text("vendor", "Vendor")}
          <FormRow label="Kind">
            {(id) => (
              <SimpleSelect
                id={id}
                value={f.kind}
                onChange={(v) => setF({ ...f, kind: v as License["kind"] })}
                options={toOptions(["License", "Contract"])}
              />
            )}
          </FormRow>
          <FormRow label="Expiry" required>
            {(id) => (
              <DateField id={id} value={f.expiry} onChange={(expiry) => setF({ ...f, expiry })} />
            )}
          </FormRow>
          {text("seatsTotal", "Seats or units owned")}
          {text("seatsUsed", "Seats or units used")}
          {text("costPerYear", "Cost per year (USD)")}
          <FormRow
            label="Linked CIs"
            className="sm:col-span-2"
            required={role.ownOnly}
            // Empty is marked required; once CIs are picked, say what's wrong with them.
            error={covers || !f.ciIds.length ? "" : "Pick only CIs you own"}
          >
            {(id) => (
              <CiPicker
                id={id}
                multiple
                value={f.ciIds}
                onChange={(ciIds) => setF({ ...f, ciIds })}
              />
            )}
          </FormRow>
        </div>
        <DialogFooter className="sm:justify-between">
          {row ? (
            <ConfirmButton
              variant="ghost"
              title={`Delete ${row.name}?`}
              text="Expiry alerts for it will stop."
              onConfirm={() => {
                void runAction(() => licensesApi.remove(row.id), "Deleted", row.name);
                onClose();
              }}
            >
              <Trash2 />
              Delete
            </ConfirmButton>
          ) : (
            <span />
          )}
          <Button disabled={!ok} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
function Licenses({ data }: { data: Pick<Database, "licenses" | "cis"> }) {
  const url = useUrlState();
  const { canType, user, role } = usePermissions();
  const edit = canType("edit", "license-ci");
  const mayEdit = (l: License) => canOnLicense({ user, role }, "edit", l, data.cis);
  const [form, setForm] = useState<License | "new" | null>(null);
  const kind = url.get("kind");
  const within = url.get("within");
  const rows = useMemo(
    () =>
      data.licenses.filter((l) => {
        const d = daysUntil(l.expiry);
        return (
          (!kind || kind.split(",").includes(l.kind)) &&
          (!within || (within === "expired" ? d < 0 : d >= 0 && d <= Number(within)))
        );
      }),
    [data.licenses, kind, within],
  );
  const within_ = (n: number) =>
    data.licenses.filter((l) => {
      const d = daysUntil(l.expiry);
      return d >= 0 && d <= n;
    }).length;
  const over = data.licenses.filter((l) => l.seatsUsed > l.seatsTotal);
  const columns = useMemo<Column<License>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        value: (l) => l.name,
        cell: (l) => (
          <span>
            <span className="block font-medium">{l.name}</span>
            <span className="text-xs text-muted-foreground">{l.vendor}</span>
          </span>
        ),
      },
      { id: "kind", header: "Kind", value: (l) => l.kind },
      {
        id: "seats",
        header: "Usage",
        value: (l) => l.seatsUsed / l.seatsTotal,
        cell: (l) => {
          const r = l.seatsUsed / Math.max(1, l.seatsTotal);
          return (
            <div className="w-44">
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span>
                  {l.seatsUsed} of {l.seatsTotal}
                </span>
                <span className={cn(r > 1 && "text-crit")}>
                  {r > 1 ? "Over limit" : `${Math.round(r * 100)}%`}
                </span>
              </div>
              <Meter
                label={`${l.name} usage`}
                value={l.seatsUsed}
                max={l.seatsTotal}
                tone={r > 1 ? "crit" : r > 0.9 ? "warn" : "primary"}
              />
            </div>
          );
        },
      },
      {
        id: "expiry",
        header: "Expiry",
        value: (l) => l.expiry,
        cell: (l) => {
          const d = daysUntil(l.expiry);
          return (
            <span className="flex items-center gap-2">
              {fmtDate(l.expiry)}
              {d < 0 ? (
                <StatusBadge value="Expired" />
              ) : (
                d <= 90 && (
                  <span
                    className={cn(
                      "rounded-full border px-2 text-xs",
                      d <= 30 ? "border-crit/30 text-crit" : "border-warn/30 text-warn",
                    )}
                  >
                    {d} days left
                  </span>
                )
              )}
            </span>
          );
        },
      },
      {
        id: "cost",
        header: "Cost per year",
        value: (l) => l.costPerYear,
        cell: (l) => fmtUsd(l.costPerYear),
        align: "right",
      },
      { id: "cis", header: "Linked CIs", value: (l) => l.ciIds.length, align: "right" },
    ],
    [],
  );
  return (
    <>
      {edit && (
        <PageActions>
          <Button onClick={() => setForm("new")}>
            <Plus />
            Add license
          </Button>
        </PageActions>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat
          label="Expiring in 30 days"
          value={within_(30)}
          tone={within_(30) ? "crit" : undefined}
        />
        <Stat
          label="Expiring in 60 days"
          value={within_(60)}
          tone={within_(60) ? "warn" : undefined}
        />
        <Stat label="Expiring in 90 days" value={within_(90)} />
        <Stat
          label="Over their limit"
          value={over.length}
          tone={over.length ? "crit" : undefined}
          hint={over[0]?.name}
        />
        <Stat
          label="Total cost per year"
          value={fmtUsd(data.licenses.reduce((n, l) => n + l.costPerYear, 0))}
        />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        initialSort={{ id: "expiry", desc: false }}
        onRowClick={edit ? (l) => mayEdit(l) && setForm(l) : undefined}
        toolbar={
          <>
            <FacetFilter
              label="Kind"
              options={toOptions(["License", "Contract"])}
              selected={url.list("kind")}
              onChange={(v) => url.set({ kind: v.join(",") })}
            />
            <FacetFilter
              label="Expiry"
              options={[
                { value: "expired", label: "Already expired" },
                ...["30", "60", "90"].map((v) => ({ value: v, label: `Within ${v} days` })),
              ]}
              selected={url.list("within")}
              onChange={(v) => url.set({ within: v.at(-1) })}
            />
          </>
        }
      />
      {form && (
        <LicenseForm
          key={form === "new" ? "new" : form.id}
          row={form === "new" ? undefined : form}
          cis={data.cis}
          onClose={() => setForm(null)}
        />
      )}
      {edit && (
        <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <Pencil className="size-3" />
          {role.ownOnly
            ? "Select a license that covers only CIs you own to edit it."
            : "Select a row to edit it."}
        </p>
      )}
    </>
  );
}
export const LicensesView = () => (
  <Resource keys={["licenses", "cis"]}>{(data) => <Licenses data={data} />}</Resource>
);
