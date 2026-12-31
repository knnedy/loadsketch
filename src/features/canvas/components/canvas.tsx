"use client";

import { useRef, useState, type DragEvent } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
} from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import { useDesigns } from "@/features/run/use-designs";
import { componentCatalog } from "@/lib/catalog/components";
import { FIT } from "@/lib/fit-view";
import { DRAG_TYPE, isConnectionValid } from "@/lib/topology/connection";
import { CARD, isPart } from "@/lib/topology/kinds";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import "../canvas.css";
import { ComponentEdge } from "../edges/component-edge";
import { EdgeRoutesProvider } from "../edges/edge-routes";
import { useAlignmentGuides } from "../hooks/use-alignment-guides";
import { useDrag } from "../hooks/use-drag";
import { ComponentNode } from "../nodes/component-node";
import { GroupNode } from "../nodes/group-node";
import { NoteNode } from "../notes/note-node";
import { AlignmentGuides } from "./alignment-guides";
import { CanvasMenu, type MenuTarget } from "./canvas-menu";
import { Dots } from "./dots";
import { EmptyCanvas } from "./empty-canvas";
import { Finder } from "./finder";
import { QuickBar } from "./quick-bar";
import { ViewSwitch } from "./view-switch";
import { ZoomBar } from "./zoom-bar";

const nodeTypes = {
  component: ComponentNode,
  "group-container": GroupNode,
  note: NoteNode,
};
const edgeTypes = { component: ComponentEdge };

// `inPage` is for a page that scrolls: the view stays where it is, and nothing
// opens that only the workspace has.
export function Canvas({ inPage = false }: { inPage?: boolean }) {
  const store = useTopologyStoreApi();
  const nodes = useTopologyStore((s) => s.nodes);
  const edges = useTopologyStore((s) => s.edges);
  const onEdgesChange = useTopologyStore((s) => s.onEdgesChange);
  const onConnect = useTopologyStore((s) => s.onConnect);
  const reconnectEdge = useTopologyStore((s) => s.reconnectEdge);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const running = useTopologyStore((s) => s.running);
  const moment = useRun((s) => s.moment?.kind);
  const drawAll = useTopologyStore((s) => s.drawAll);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const showMiniMap = useTopologyStore((s) => s.showMiniMap);
  const snapToGrid = useTopologyStore((s) => s.snapToGrid);
  const { guides, handleNodesChange, clearGuides } = useAlignmentGuides();
  const { select, addComponent, openSmall } = useDiagram();
  const { testDesignOf } = useDesigns();
  const { screenToFlowPosition } = useReactFlow();
  const drag = useDrag({ copies: !inPage });
  const [target, setTarget] = useState<MenuTarget>({ kind: "canvas" });
  // Set while a link's end is dragged, until it lands somewhere valid.
  const loose = useRef(false);
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches);
  const linkable = !readOnly && !inPage;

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
    });
  };

  const onDrop = (event: DragEvent) => {
    if (readOnly) return;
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
    <ContextMenu.Root disabled={inPage}>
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
            onNodesChange={(changes) => handleNodesChange(drag.redirect(changes))}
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
            onNodeDragStart={(event, _, dragged) => drag.start(event, dragged)}
            onNodeDrag={(event, _, dragged) => drag.move(event, dragged)}
            onNodeDragStop={(_, __, dragged) => stopDrag(dragged)}
            onSelectionDragStart={drag.start}
            onSelectionDrag={drag.move}
            onSelectionDragStop={(_, dragged) => stopDrag(dragged)}
            nodesDraggable={!readOnly && !(inPage && touch)}
            nodesConnectable={linkable}
            edgesReconnectable={linkable}
            panOnDrag={!inPage}
            zoomOnPinch={!inPage}
            zoomOnDoubleClick={!inPage}
            zoomOnScroll={!inPage}
            preventScrolling={!inPage}
            onNodeClick={(_, node) => testDesignOf(node.id)}
            onNodeContextMenu={(event, node) => {
              // Someone viewing a design has nothing to do to one item.
              if (readOnly && !(running && isPart(node))) {
                return event.stopPropagation();
              }
              if (!node.selected) select([node.id]);
              setTarget({ kind: "node", id: node.id });
            }}
            onEdgeContextMenu={(event, edge) => {
              // Someone viewing a shared diagram can't change a link.
              if (readOnly) return event.stopPropagation();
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
            // Cards off screen would still redraw every second of a run.
            onlyRenderVisibleElements={!drawAll}
            data-drawing={drawAll ?? undefined}
            data-moment={moment}
            data-copying={drag.copying || undefined}
            minZoom={0.15}
            maxZoom={2}
            fitView
            fitViewOptions={FIT}
            onInit={() => !inPage && openSmall()}
            className={`bg-(--canvas)! ${inPage ? "in-page" : ""}`}>
            <Dots />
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
        {nodes.length === 0 && !inPage && <EmptyCanvas />}
        {!inPage && <ZoomBar />}
        {!inPage && <ViewSwitch />}
        {!inPage && <Finder />}
      </ContextMenu.Trigger>
      <CanvasMenu target={target} />
    </ContextMenu.Root>
  );
}
