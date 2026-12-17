"use client";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CI, CIType, Relationship } from "@/types";
import { STATUS_COLOR } from "./status";

type CiNodeData = {
  ci: CI;
  icon: string;
  typeName: string;
  root: boolean;
  colorBy: "status" | "health";
  connectable: boolean;
};
type CiNode = Node<CiNodeData, "ci">;

function CiNodeCard({ data, selected }: NodeProps<CiNode>) {
  const { ci, icon, typeName, root, colorBy, connectable } = data;
  const key = colorBy === "status" ? ci.status : ci.health;
  const color = STATUS_COLOR[key];
  const handle = cn(
    "size-2.5! border-2! border-(--popover)! bg-(--series-soft)!",
    !connectable && "opacity-0!",
  );
  return (
    <div
      className={cn(
        "flex w-48 items-center gap-2.5 rounded-xl border bg-popover px-2.5 py-2 text-popover-foreground shadow-lg",
        root && "ring-2 ring-primary",
        selected && "border-foreground/50",
      )}
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <Handle type="target" position={Position.Top} className={handle} />
      <Icon name={icon} className="size-4 shrink-0" />
      <div className="min-w-0">
        <p className="truncate text-xs font-medium">{ci.name}</p>
        <p className="truncate text-[10px] text-muted-foreground">
          {typeName} · {key === "ok" ? "Healthy" : humanize(key)}
        </p>
      </div>
      <Handle type="source" position={Position.Bottom} className={handle} />
    </div>
  );
}
const nodeTypes = { ci: CiNodeCard };

/** Place each layer on its own row, centred, wrapping wide layers onto extra rows. */
export function layoutLayers(
  layers: string[][],
  perRow = 7,
  stagger = false,
): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (const layer of layers) {
    for (let i = 0; i < layer.length; i += perRow) {
      const row = layer.slice(i, i + perRow);
      row.forEach((id, k) =>
        pos.set(id, { x: (k - (row.length - 1) / 2) * 215 + ((i / perRow) % 2) * 60, y }),
      );
      y += 85;
    }
    if (layer.length) y += 55;
  }
  // With one box per layer, a link that skips a layer would run behind the box in between and look like two links. Step the boxes sideways.
  const middle = layers.filter((l) => l.length).slice(2, -1);
  if (stagger && middle.length > 1 && middle.every((l) => l.length === 1))
    middle.forEach(([id], i) => pos.set(id, { x: i % 2 ? 135 : -135, y: pos.get(id)?.y ?? 0 }));
  return pos;
}

const FIT = { padding: "28px", maxZoom: 1.1 } as const;

export interface GraphProps {
  cis: CI[];
  types: CIType[];
  relationships: Relationship[];
  positions: Map<string, { x: number; y: number }>;
  rootId?: string;
  colorBy?: "status" | "health";
  onSelect?: (id: string) => void;
  onConnect?: (source: string, target: string) => void;
  onEdgeSelect?: (id: string) => void;
  minimap?: boolean;
  className?: string;
  label: string;
}

function Flow({
  cis,
  types,
  relationships,
  positions,
  rootId,
  colorBy = "status",
  onSelect,
  onConnect,
  onEdgeSelect,
  minimap,
}: GraphProps) {
  const initial = useMemo<CiNode[]>(
    () =>
      cis.map((ci) => {
        const type = types.find((t) => t.id === ci.typeId);
        return {
          id: ci.id,
          type: "ci",
          position: positions.get(ci.id) ?? { x: 0, y: 0 },
          data: {
            ci,
            icon: type?.icon ?? "box",
            typeName: type?.name ?? "",
            root: ci.id === rootId,
            colorBy,
            connectable: Boolean(onConnect),
          },
          ariaLabel: `${ci.name}, ${type?.name}, ${ci.status}`,
        };
      }),
    [cis, types, positions, rootId, colorBy, onConnect],
  );
  const [nodes, setNodes] = useState(initial);
  const edges = useMemo<Edge[]>(() => {
    const ids = new Map(cis.map((c) => [c.id, c.name]));
    return relationships
      .filter((r) => ids.has(r.sourceId) && ids.has(r.targetId))
      .map((r) => ({
        id: r.id,
        ariaLabel: `${ids.get(r.sourceId)} ${humanize(r.type).toLowerCase()} ${ids.get(r.targetId)}`,
        interactionWidth: 26,
        source: r.sourceId,
        target: r.targetId,
        label: cis.length <= 30 ? humanize(r.type) : undefined,
        labelStyle: { fontSize: 10 },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
      }));
  }, [cis, relationships]);
  // Fit again once nodes are measured, and whenever the panel changes size.
  const { fitView } = useReactFlow();
  const measured = useNodesInitialized();
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!measured || !frame.current) return;
    const observer = new ResizeObserver(() => requestAnimationFrame(() => void fitView(FIT)));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [fitView, measured]);
  const onNodesChange = useCallback(
    (changes: NodeChangeset<CiNode>) => setNodes((prev) => changes.applyTo(prev)),
    [],
  );
  return (
    <ReactFlow
      ref={frame}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeClick={(_, n) => onSelect?.(n.id)}
      onEdgeClick={(_, e) => onEdgeSelect?.(e.id)}
      className={cn(onEdgeSelect && "links-editable")}
      onKeyDown={(e) => {
        const edge = (e.target as Element).closest?.(".react-flow__edge")?.getAttribute("data-id");
        if (edge && onEdgeSelect && ["Delete", "Backspace", "Enter"].includes(e.key)) {
          e.preventDefault();
          onEdgeSelect(edge);
        }
      }}
      onConnect={(c: Connection) => {
        if (c.source && c.target) onConnect?.(c.source, c.target);
      }}
      nodesConnectable={Boolean(onConnect)}
      deleteKeyCode={null}
      fitView
      fitViewOptions={FIT}
      minZoom={0.15}
      proOptions={{ hideAttribution: false }}
    >
      <Background gap={22} size={1} color="var(--border)" />
      <Controls showInteractive={false} />
      {minimap && cis.length > 10 && (
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            const d = n.data as CiNodeData;
            return STATUS_COLOR[colorBy === "status" ? d.ci.status : d.ci.health];
          }}
          className="hidden! md:block!"
        />
      )}
    </ReactFlow>
  );
}

export function CiGraph(props: GraphProps) {
  // Remount when the set of nodes or their layout changes, so positions are recalculated.
  const key = `${props.rootId}|${props.colorBy}|${props.cis.map((c) => c.id + c.status + c.health).join()}`;
  return (
    <div
      role="region"
      aria-label={props.label}
      className={cn("glass h-[34rem] overflow-hidden", props.className)}
    >
      <ReactFlowProvider>
        <Flow key={key} {...props} />
      </ReactFlowProvider>
    </div>
  );
}
