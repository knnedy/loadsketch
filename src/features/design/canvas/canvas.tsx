"use client";

import { useRef, useState, type DragEvent } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
  type OnSelectionChangeParams,
} from "@xyflow/react";
import { AlignmentGuides } from "@/features/canvas/components/alignment-guides";
import { EdgeRoutesProvider } from "@/features/canvas/edges/edge-routes";
import { useAlignmentGuides } from "@/features/canvas/hooks/use-alignment-guides";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { componentCatalog } from "@/lib/catalog/components";
import { isConnectionValid } from "@/lib/topology/connection";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { CARD } from "../kinds";
import { useWorkspace } from "../use-workspace";
import { CanvasMenu, type MenuTarget } from "./canvas-menu";
import { useDrag } from "./drag";
import { EmptyCanvas } from "./empty-canvas";
import { GroupNode } from "./group-node";
import { Link } from "./link";
import { NoteNode } from "./note-node";
import { PartNode } from "./part-node";
import { QuickBar } from "./quick-bar";
import { ZoomBar } from "./zoom-bar";

export const DRAG_TYPE = "application/x-faultscape-component";

const nodeTypes = {
  component: PartNode,
  "group-container": GroupNode,
  note: NoteNode,
};
const edgeTypes = { component: Link };

export function Canvas() {
  const store = useTopologyStoreApi();
  const nodes = useTopologyStore((s) => s.nodes);
  const edges = useTopologyStore((s) => s.edges);
  const onEdgesChange = useTopologyStore((s) => s.onEdgesChange);
  const onConnect = useTopologyStore((s) => s.onConnect);
  const reconnectEdge = useTopologyStore((s) => s.reconnectEdge);
  const syncSelection = useTopologyStore((s) => s.syncSelection);
  const showMiniMap = useTopologyStore((s) => s.showMiniMap);
  const snapToGrid = useTopologyStore((s) => s.snapToGrid);
  const { guides, handleNodesChange, clearGuides } = useAlignmentGuides();
  const { select, openLibrary, addComponent } = useWorkspace();
  const { screenToFlowPosition } = useReactFlow();
  const drag = useDrag();
  const [target, setTarget] = useState<MenuTarget>({ kind: "canvas" });
  // Set while a link's end is dragged, until it lands somewhere valid.
  const loose = useRef(false);

  const valid = (link: Connection | Edge) =>
    isConnectionValid(link as Connection, store.getState().edges);

  // Dropping a new link on empty canvas asks what should be there.
  const onConnectEnd = (
    event: MouseEvent | TouchEvent,
    link: FinalConnectionState,
  ) => {
    if (link.toNode || link.fromHandle?.type !== "source") return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    const { x, y } = screenToFlowPosition({ x: point.clientX, y: point.clientY });
    openLibrary({
      tab: "components",
      at: { x, y: y - CARD.height / 2 },
      after: link.fromNode!.id,
      once: true,
    });
  };

  const onDrop = (event: DragEvent) => {
    const id = event.dataTransfer.getData(DRAG_TYPE);
    const component = componentCatalog.find((item) => item.id === id);
    if (!component) return;
    event.preventDefault();
    const { x, y } = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    addComponent(component, {
      at: { x: x - CARD.width / 2, y: y - CARD.height / 2 },
    });
  };

  const stopDrag = (dragged: AppNode[]) => {
    clearGuides();
    drag.stop(dragged);
  };

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        className="absolute inset-0"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
        }}
        onDrop={onDrop}>
        <EdgeRoutesProvider>
          <ReactFlow<AppNode, AppEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onConnectEnd={onConnectEnd}
            isValidConnection={valid}
            onReconnectStart={() => {
              loose.current = true;
            }}
            onReconnect={(edge, link) => {
              loose.current = false;
              if (isConnectionValid(link, edges, edge.id)) reconnectEdge(edge, link);
            }}
            onReconnectEnd={(_, edge) => {
              if (loose.current) store.getState().deleteEdge(edge.id);
              loose.current = false;
            }}
            onNodeDragStart={drag.start}
            onNodeDragStop={(_, __, dragged) => stopDrag(dragged)}
            onSelectionDragStart={drag.start}
            onSelectionDragStop={(_, dragged) => stopDrag(dragged)}
            onSelectionChange={(chosen: OnSelectionChangeParams<AppNode, AppEdge>) =>
              syncSelection(
                chosen.nodes.map((node) => node.id),
                chosen.edges.map((edge) => edge.id),
              )
            }
            onNodeContextMenu={(_, node) => {
              if (!node.selected) select([node.id]);
              setTarget({ kind: "node", id: node.id });
            }}
            onEdgeContextMenu={(_, edge) => {
              select([], [edge.id]);
              setTarget({ kind: "edge", id: edge.id });
            }}
            onPaneContextMenu={(event) =>
              setTarget({
                kind: "canvas",
                at: screenToFlowPosition({ x: event.clientX, y: event.clientY }),
              })
            }
            attributionPosition="bottom-left"
            deleteKeyCode={null}
            snapToGrid={snapToGrid}
            snapGrid={[24, 24]}
            elevateNodesOnSelect={false}
            elevateEdgesOnSelect={false}
            minZoom={0.15}
            maxZoom={2}
            fitView
            fitViewOptions={{ maxZoom: 1.1, minZoom: 0.24, padding: "40px" }}
            className="bg-(--canvas)!">
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.5}
              color="color-mix(in oklch, var(--line) 55%, transparent)"
            />
            {showMiniMap && (
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                nodeColor="var(--line)"
                nodeBorderRadius={14}
                maskColor="color-mix(in oklch, var(--background) 60%, transparent)"
                className="panel mr-4! mb-18! overflow-hidden"
              />
            )}
            <AlignmentGuides guides={guides} />
            <QuickBar />
          </ReactFlow>
        </EdgeRoutesProvider>
        {nodes.length === 0 && <EmptyCanvas />}
        <ZoomBar />
      </ContextMenu.Trigger>
      <CanvasMenu target={target} />
    </ContextMenu.Root>
  );
}
