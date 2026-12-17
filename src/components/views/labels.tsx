"use client";
import { Printer, ScanLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CiPicker, SimpleSelect } from "@/components/cmdb/controls";
import { QrLabel } from "@/components/cmdb/qr-label";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import type { Database } from "@/types";

const KEYS = ["cis", "ciTypes"] as const;
function Labels({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const [ids, setIds] = useState<string[]>(() =>
    data.cis
      .filter((c) => c.typeId === "server")
      .slice(0, 9)
      .map((c) => c.id),
  );
  const [type, setType] = useState("");
  const chosen = data.cis.filter((c) => ids.includes(c.id));
  return (
    <>
      <PageActions>
        <Button variant="outline" nativeButton={false} render={<Link href="/scan" />}>
          <ScanLine />
          Simulate a scan
        </Button>
        <Button disabled={!chosen.length} onClick={() => window.print()}>
          <Printer />
          Print {chosen.length} labels
        </Button>
      </PageActions>
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr] lg:items-start">
        <div className="glass flex flex-col gap-3 p-4 text-sm">
          <p className="font-medium">Choose CIs</p>
          <SimpleSelect
            label="Add all of a type"
            placeholder="Add all of a type"
            value={type}
            onChange={(v) => {
              setType("");
              setIds([
                ...new Set([...ids, ...data.cis.filter((c) => c.typeId === v).map((c) => c.id)]),
              ]);
            }}
            options={data.ciTypes.map((t) => ({ value: t.id, label: t.name }))}
          />
          <CiPicker multiple value={ids} onChange={setIds} />
          <Button variant="ghost" size="sm" disabled={!ids.length} onClick={() => setIds([])}>
            Clear all
          </Button>
        </div>
        {chosen.length ? (
          <div className="print-area grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {chosen.map((c) => (
              <QrLabel
                key={c.id}
                ci={c}
                typeName={data.ciTypes.find((t) => t.id === c.typeId)?.name ?? ""}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="No CIs chosen" text="Pick CIs on the left to build a label sheet." />
        )}
      </div>
    </>
  );
}
export const LabelsView = () => (
  <Resource keys={KEYS} skeleton="cards">
    {(data) => <Labels data={data} />}
  </Resource>
);
