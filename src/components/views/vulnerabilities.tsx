"use client";
import { useMemo } from "react";
import {
  CiLink,
  Details,
  FacetFilter,
  FormRow,
  SimpleSelect,
  Stat,
  toOptions,
} from "@/components/cmdb/controls";
import { DataTable, type Column } from "@/components/cmdb/data-table";
import { Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { useRouter } from "next/navigation";
import { runAction } from "@/lib/actions";
import { vulnerabilitiesApi } from "@/lib/api";
import { cvssLabel } from "@/lib/domain";
import { fmtDate } from "@/lib/format";
import { PRIORITIES, type Database, type Vulnerability } from "@/types";

const STATES = ["Open", "Mitigating", "Patched", "Risk Accepted"] as const;
function Vulns({ data }: { data: Pick<Database, "vulnerabilities" | "cis"> }) {
  const url = useUrlState();
  const router = useRouter();
  const { can } = usePermissions();
  const q = url.get("q").toLowerCase();
  const sev = url.get("severity");
  const st = url.get("status");
  const all = useMemo(() => {
    const ids = new Set(data.cis.map((c) => c.id));
    return data.vulnerabilities.map((v) => ({
      ...v,
      affectedCiIds: v.affectedCiIds.filter((id) => ids.has(id)),
    }));
  }, [data]);
  const rows = useMemo(
    () =>
      all.filter(
        (v) =>
          (!q ||
            `${v.cve} ${v.title} ${v.software} ${v.affectedVersion}`.toLowerCase().includes(q)) &&
          (!sev || sev.split(",").includes(cvssLabel(v.cvss))) &&
          (!st || st.split(",").includes(v.status)),
      ),
    [all, q, sev, st],
  );
  const live = all.filter((v) => v.status === "Open" || v.status === "Mitigating");
  const exposed = new Set(live.flatMap((v) => v.affectedCiIds)).size;
  const open = all.find((v) => v.id === url.get("id"));
  const columns = useMemo<Column<Vulnerability>[]>(
    () => [
      {
        id: "cve",
        header: "Vulnerability",
        value: (v) => v.cve,
        cell: (v) => (
          <span>
            <span className="block font-medium">{v.title}</span>
            <span className="font-mono text-[11px] text-muted-foreground">{v.cve}</span>
          </span>
        ),
      },
      {
        id: "cvss",
        header: "CVSS",
        value: (v) => v.cvss,
        cell: (v) => (
          <span className="flex items-center gap-2">
            <span className="w-7 tabular-nums">{v.cvss.toFixed(1)}</span>
            <StatusBadge value={cvssLabel(v.cvss)} />
          </span>
        ),
      },
      { id: "sw", header: "Affected version", value: (v) => `${v.software} ${v.affectedVersion}` },
      { id: "n", header: "Affected CIs", value: (v) => v.affectedCiIds.length, align: "right" },
      {
        id: "st",
        header: "Status",
        value: (v) => v.status,
        cell: (v) => <StatusBadge value={v.status} />,
      },
      {
        id: "pub",
        header: "Published",
        value: (v) => v.publishedAt,
        cell: (v) => fmtDate(v.publishedAt),
      },
    ],
    [],
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Unpatched" value={live.length} />
        <Stat label="Critical" value={live.filter((v) => v.cvss >= 9).length} tone="crit" />
        <Stat
          label="High"
          value={live.filter((v) => v.cvss >= 7 && v.cvss < 9).length}
          tone="warn"
        />
        <Stat label="Exposed CIs" value={exposed} hint={`of ${data.cis.length}`} />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        initialSort={{ id: "cvss", desc: true }}
        onRowClick={(v) => url.set({ id: v.id })}
        toolbar={
          <>
            <Input
              aria-label="Search vulnerabilities"
              placeholder="CVE or software…"
              className="w-full sm:w-60"
              value={url.get("q")}
              onChange={(e) => url.set({ q: e.target.value })}
            />
            <FacetFilter
              label="Severity"
              options={toOptions(PRIORITIES)}
              selected={url.list("severity")}
              onChange={(v) => url.set({ severity: v.join(",") })}
            />
            <FacetFilter
              label="Status"
              options={toOptions(STATES)}
              selected={url.list("status")}
              onChange={(v) => url.set({ status: v.join(",") })}
            />
          </>
        }
      />
      <p className="px-1 text-xs text-muted-foreground">
        CVE entries are invented for this demo. Their IDs start with SIM so they cannot be mistaken
        for real advisories.
      </p>
      <Sheet
        open={Boolean(open)}
        onOpenChange={(o) => {
          if (!o) url.set({ id: null });
        }}
      >
        <SheetContent className="w-full! sm:max-w-md!">
          {open && (
            <>
              <SheetHeader className="pr-12">
                <SheetDescription className="font-mono text-xs">{open.cve}</SheetDescription>
                <SheetTitle>{open.title}</SheetTitle>
              </SheetHeader>
              <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6">
                <FormRow label="Status">
                  {(id) => (
                    <SimpleSelect
                      id={id}
                      disabled={!can("approve")}
                      value={open.status}
                      options={toOptions(STATES)}
                      onChange={(v) =>
                        void runAction(
                          () =>
                            vulnerabilitiesApi.update(open.id, {
                              status: v as Vulnerability["status"],
                            }),
                          `Marked ${v.toLowerCase()}`,
                          open.cve,
                        )
                      }
                    />
                  )}
                </FormRow>
                <Details
                  rows={[
                    ["CVSS", `${open.cvss.toFixed(1)} ${cvssLabel(open.cvss)}`],
                    ["Software", open.software],
                    ["Affected version", open.affectedVersion],
                    ["Fixed in", open.fixedVersion],
                    ["Published", fmtDate(open.publishedAt)],
                  ]}
                />
                <div>
                  <p className="mb-1 font-medium">
                    Affected CIs{" "}
                    <span className="text-muted-foreground">{open.affectedCiIds.length}</span>
                  </p>
                  <ul>
                    {open.affectedCiIds.map((id) => (
                      <li key={id} className="border-b py-2">
                        <CiLink id={id} />
                      </li>
                    ))}
                    {!open.affectedCiIds.length && (
                      <li className="text-muted-foreground">No CI runs this version.</li>
                    )}
                  </ul>
                </div>
                {open.affectedCiIds.length > 0 && can("tickets") && (
                  <Button variant="outline" onClick={() => router.push("/changes?new=1")}>
                    Plan a patch change
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
export const VulnerabilitiesView = () => (
  <Resource keys={["vulnerabilities", "cis"]}>{(data) => <Vulns data={data} />}</Resource>
);
