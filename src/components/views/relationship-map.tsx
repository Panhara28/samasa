"use client";
import { ExternalLink, LayoutGrid, Plus, Unlink } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CiLink,
  CiPicker,
  ConfirmButton,
  ConfirmDialog,
  Details,
  UserName,
} from "@/components/cmdb/controls";
import { CiGraph, layoutLayers } from "@/components/cmdb/graph";
import { Resource } from "@/components/cmdb/states";
import { STATUS_COLOR, StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { removeRelationship } from "@/lib/api";
import { walk } from "@/lib/domain";
import { fmtAgo, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CI_STATUSES, RELATION_TYPES, type Database, type Relationship } from "@/types";
import { RelationDialog } from "./ci-detail";

const KEYS = ["cis", "ciTypes", "relationships", "services"] as const;
const MAX_NODES = 80;

function MapView({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { canCi, canAny } = usePermissions();
  const [layoutRun, setLayoutRun] = useState(0);
  const [link, setLink] = useState<{ source: string; target?: string } | null>(null);
  const [cutId, setCutId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const rootId = data.cis.some((c) => c.id === url.get("root"))
    ? url.get("root")
    : (data.services[0]?.supportingCiIds[0] ?? data.cis[0]?.id ?? "");
  const depth = Math.min(3, Math.max(1, Number(url.get("depth", "2")) || 2));
  const hidden = url.list("hide");
  const hiddenKey = url.get("hide");

  const graph = useMemo(() => {
    const off = new Set(hiddenKey.split(","));
    const types = new Set(RELATION_TYPES.filter((t) => !off.has(t)));
    const rels = data.relationships.filter((r) => types.has(r.type));
    const up = walk([rootId], rels, "upstream", depth);
    const upIds = new Set(up.map((n) => n.id));
    const down = walk([rootId], rels, "downstream", depth).filter((n) => !upIds.has(n.id));
    const all = [...up, ...down].sort((a, b) => a.depth - b.depth);
    const keep = new Set([rootId, ...all.slice(0, MAX_NODES).map((n) => n.id)]);
    const layers = [
      ...[3, 2, 1].map((d) => up.filter((n) => n.depth === d)),
      null,
      ...[1, 2, 3].map((d) => down.filter((n) => n.depth === d)),
    ].map((l) => (l ? l.filter((n) => keep.has(n.id)).map((n) => n.id) : [rootId]));
    return {
      cis: data.cis.filter((c) => keep.has(c.id)),
      rels,
      positions: layoutLayers(layers),
      total: all.length + 1,
    };
  }, [data, rootId, depth, hiddenKey]);

  const root = data.cis.find((c) => c.id === rootId);
  const canLink = canAny("edit");
  const connect = useCallback((source: string, target: string) => setLink({ source, target }), []);
  const open = data.cis.find((c) => c.id === openId);
  const openRels = data.relationships.filter((r) => r.sourceId === openId || r.targetId === openId);

  const ciOf = (id: string) => data.cis.find((c) => c.id === id);
  const canCut = (r: Relationship) => {
    const source = ciOf(r.sourceId);
    return Boolean(source && canCi("edit", source));
  };
  const sentence = (r: Relationship) =>
    `${ciOf(r.sourceId)?.name} ${humanize(r.type).toLowerCase()} ${ciOf(r.targetId)?.name}`;
  const cut = (r: Relationship) =>
    void runAction(
      () => removeRelationship(r.id),
      "Disconnected",
      `${ciOf(r.sourceId)?.name} and ${ciOf(r.targetId)?.name}. Both are still in the CMDB.`,
    );
  const cutting = data.relationships.find((r) => r.id === cutId);
  const selectEdge = (id: string) => {
    const r = data.relationships.find((x) => x.id === id);
    if (r && canCut(r)) setCutId(id);
    else
      toast.error("You cannot remove this link", {
        description: "You need edit permission on the CI it starts from.",
      });
  };

  return (
    <>
      <PageActions>
        <Button variant="outline" onClick={() => setLayoutRun((n) => n + 1)}>
          <LayoutGrid />
          Auto-layout
        </Button>
        {root && canCi("edit", root) && (
          <Button onClick={() => setLink({ source: rootId })}>
            <Plus />
            Add relationship
          </Button>
        )}
      </PageActions>
      <div className="glass flex flex-wrap items-center gap-x-5 gap-y-3 p-3">
        <CiPicker
          className="w-full sm:w-64"
          value={rootId ? [rootId] : []}
          onChange={([id]) => url.set({ root: id })}
        />
        <div role="group" aria-label="Depth" className="flex items-center gap-1 text-sm">
          <span className="mr-1 text-muted-foreground">Depth</span>
          {[1, 2, 3].map((d) => (
            <Button
              key={d}
              size="sm"
              variant={depth === d ? "secondary" : "ghost"}
              aria-pressed={depth === d}
              onClick={() => url.set({ depth: String(d) })}
            >
              {d} {d === 1 ? "hop" : "hops"}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="Relationship types" className="flex flex-wrap gap-1.5">
          {RELATION_TYPES.map((t) => {
            const on = !hidden.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  url.set({ hide: (on ? [...hidden, t] : hidden.filter((x) => x !== t)).join(",") })
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs focus-visible:outline-2",
                  on ? "border-primary/50 bg-primary/15" : "text-muted-foreground line-through",
                )}
              >
                {humanize(t)}
              </button>
            );
          })}
        </div>
      </div>
      <CiGraph
        key={layoutRun}
        label="Relationship map"
        className="h-[calc(100svh-18rem)] min-h-[30rem]"
        cis={graph.cis}
        types={data.ciTypes}
        relationships={graph.rels}
        positions={graph.positions}
        rootId={rootId}
        onSelect={setOpenId}
        onConnect={canLink ? connect : undefined}
        onEdgeSelect={canLink ? selectEdge : undefined}
        minimap
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-muted-foreground">
        {CI_STATUSES.map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm" style={{ background: STATUS_COLOR[s] }} />
            {s}
          </span>
        ))}
        <span className="ml-auto">
          {graph.total > graph.cis.length
            ? `Showing the ${graph.cis.length} nearest of ${graph.total} CIs`
            : `${graph.cis.length} ${graph.cis.length === 1 ? "CI" : "CIs"}`}
          .{" "}
          {canLink &&
            "Drag from the bottom dot of one node to the top dot of another to link them. Select a line to disconnect."}
        </span>
      </div>
      {link && (
        <RelationDialog
          open
          onOpenChange={() => setLink(null)}
          sourceId={link.source}
          targetId={link.target}
        />
      )}
      <ConfirmDialog
        open={Boolean(cutting)}
        onOpenChange={(o) => {
          if (!o) setCutId(null);
        }}
        title="Disconnect these two CIs?"
        text={
          cutting
            ? `${sentence(cutting)}. Only the link is removed. Neither CI is deleted. A CI with no other path to the centre leaves this map.`
            : ""
        }
        confirmLabel="Disconnect"
        onConfirm={() => {
          if (cutting) cut(cutting);
        }}
      />
      <Sheet
        open={Boolean(open)}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
      >
        <SheetContent className="sm:max-w-md!">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription>
                  {data.ciTypes.find((t) => t.id === open.typeId)?.name} · {open.id}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-4">
                <div className="mb-3 flex gap-2">
                  <StatusBadge value={open.status} />
                  <StatusBadge value={open.health} />
                </div>
                <Details
                  rows={[
                    ["Owner", <UserName key="o" id={open.ownerId} />],
                    ["Environment", open.environment],
                    ["IP", open.ipAddress || "–"],
                    ["Last seen", fmtAgo(open.lastSeen)],
                  ]}
                />
                <p className="mt-5 mb-1 font-medium">{openRels.length} relationships</p>
                <ul>
                  {openRels.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 border-b py-2">
                      <span className="w-24 shrink-0 text-xs text-muted-foreground">
                        {r.sourceId === open.id ? humanize(r.type) : "Required by"}
                      </span>
                      <CiLink
                        id={r.sourceId === open.id ? r.targetId : r.sourceId}
                        className="min-w-0 flex-1"
                      />
                      {canCut(r) && (
                        <ConfirmButton
                          variant="ghost"
                          size="sm"
                          aria-label={`Disconnect: ${sentence(r)}`}
                          title="Disconnect these two CIs?"
                          text={`${sentence(r)}. Only the link is removed. Neither CI is deleted.`}
                          confirmLabel="Disconnect"
                          onConfirm={() => cut(r)}
                        >
                          <Unlink />
                          Disconnect
                        </ConfirmButton>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <SheetFooter className="flex-row">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    url.set({ root: open.id });
                    setOpenId(null);
                  }}
                >
                  Use as root
                </Button>
                <Button
                  className="flex-1"
                  nativeButton={false}
                  render={<Link href={`/cis/${open.id}`} />}
                >
                  <ExternalLink />
                  Open CI
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
export const RelationshipMapView = () => (
  <Resource keys={KEYS}>{(data) => <MapView data={data} />}</Resource>
);
