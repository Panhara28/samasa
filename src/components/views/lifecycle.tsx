"use client";
import { useMemo, useState } from "react";
import { CiLink, SimpleSelect, toOptions } from "@/components/cmdb/controls";
import { Resource } from "@/components/cmdb/states";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { updateCi } from "@/lib/api";
import { daysUntil, fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  LIFECYCLE_STAGES,
  type CI,
  type CIStatus,
  type Database,
  type LifecycleStage,
} from "@/types";

const KEYS = ["cis", "ciTypes"] as const;
const STATUS_FOR: Record<LifecycleStage, CIStatus> = {
  Ordered: "Planned",
  "In Stock": "Planned",
  Deployed: "Active",
  Maintenance: "In Maintenance",
  Retired: "Retired",
  Disposed: "Retired",
};
const PAGE = 12;

function Board({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { canCi } = usePermissions();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<LifecycleStage | null>(null);
  const [more, setMore] = useState<Record<string, number>>({});
  const type = url.get("type", "server");
  const cis = useMemo(
    () => data.cis.filter((c) => type === "all" || c.typeId === type),
    [data.cis, type],
  );
  const move = (ci: CI | undefined, stage: LifecycleStage) => {
    if (ci && ci.lifecycleStage !== stage && canCi("edit", ci))
      void runAction(
        () => updateCi(ci.id, { lifecycleStage: stage, status: STATUS_FOR[stage] }),
        `${ci.name} moved to ${stage}`,
        `Status is now ${STATUS_FOR[stage]}`,
      );
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <SimpleSelect
          label="CI type"
          className="w-52"
          value={type}
          onChange={(v) => url.set({ type: v })}
          options={[
            { value: "all", label: "All CI types" },
            ...data.ciTypes.map((t) => ({ value: t.id, label: t.name })),
          ]}
        />
        <p className="text-sm text-muted-foreground">
          Drag a card to another stage, or use the menu on the card.
        </p>
      </div>
      <div className="-mx-2 overflow-x-auto px-2 pb-2">
        <div className="grid min-w-[68rem] grid-cols-6 gap-3">
          {LIFECYCLE_STAGES.map((stage) => {
            const list = cis.filter((c) => c.lifecycleStage === stage);
            const limit = more[stage] ?? PAGE;
            return (
              <section
                key={stage}
                aria-label={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(stage);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  move(
                    data.cis.find((c) => c.id === drag),
                    stage,
                  );
                  setDrag(null);
                }}
                className={cn(
                  "glass flex min-h-96 flex-col gap-2 p-2.5",
                  over === stage && "border-primary!",
                )}
              >
                <h2 className="flex justify-between px-1 pb-1 text-sm font-medium">
                  {stage}
                  <span className="text-muted-foreground tabular-nums">{list.length}</span>
                </h2>
                {list.slice(0, limit).map((c) => {
                  const edit = canCi("edit", c);
                  const left = c.warrantyExpiry ? daysUntil(c.warrantyExpiry) : null;
                  return (
                    <article
                      key={c.id}
                      draggable={edit}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        setDrag(c.id);
                      }}
                      className={cn(
                        "rounded-xl border bg-muted/40 p-2.5 text-xs",
                        edit && "cursor-grab",
                        drag === c.id && "opacity-50",
                      )}
                    >
                      <CiLink id={c.id} className="text-sm" />
                      <p className="mt-1 text-muted-foreground">Bought {fmtDate(c.purchaseDate)}</p>
                      <p
                        className={cn(
                          "mb-2",
                          left !== null && left < 0 ? "text-warn" : "text-muted-foreground",
                        )}
                      >
                        {left === null
                          ? "No warranty date"
                          : left < 0
                            ? "Warranty expired"
                            : `Warranty ${fmtDate(c.warrantyExpiry)}`}
                      </p>
                      <SimpleSelect
                        label={`Stage of ${c.name}`}
                        disabled={!edit}
                        className="h-7! text-xs"
                        value={stage}
                        onChange={(v) => move(c, v as LifecycleStage)}
                        options={toOptions(LIFECYCLE_STAGES)}
                      />
                    </article>
                  );
                })}
                {list.length > limit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setMore({ ...more, [stage]: limit + PAGE })}
                  >
                    Show {Math.min(PAGE, list.length - limit)} more
                  </Button>
                )}
                {!list.length && (
                  <p className="px-1 py-6 text-center text-xs text-muted-foreground">
                    Nothing here
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
export const LifecycleView = () => (
  <Resource keys={KEYS}>{(data) => <Board data={data} />}</Resource>
);
