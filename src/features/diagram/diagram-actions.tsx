"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import {
  getViewportForBounds,
  useReactFlow,
  useReactFlowStoreApi,
  type ReactFlowInstance,
} from "@xyflow/react";
import type { ComponentDef } from "@/lib/catalog/components";
import type { Template } from "@/lib/catalog/templates";
import { FIT } from "@/lib/fit-view";
import type { Target } from "@/lib/simulation/findings";
import { cardOf, isPart, lookOf } from "@/lib/topology/kinds";
import { boxOf, freeSpot, type Point } from "@/lib/topology/placement";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { useTopologyStoreApi } from "./store/topology-provider";
import type { TopologyStore } from "./store/topology-store";

const SAME_EDIT_MS = 800;
const NOTE_WIDTH = 240;

const calmly = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;

// Edits with the same key in quick succession are one step to undo.
function createEditor(store: TopologyStore) {
  let last = { key: "", at: 0 };
  return (key: string, change: () => void) => {
    const now = Date.now();
    const same = last.key === key && now - last.at < SAME_EDIT_MS;
    last = { key, at: now };
    const history = store.temporal.getState();
    if (same) history.pause();
    change();
    if (same) history.resume();
  };
}

// Everything a person does to the diagram, together with where the view goes.
function createActions(
  store: TopologyStore,
  flow: ReactFlowInstance<AppNode, AppEdge>,
  paneOf: () => HTMLElement | null,
) {
  const topology = store.getState;
  const edit = createEditor(store);
  const { select } = topology();

  const showAll = () => {
    // Waits for React Flow to measure what was just added.
    setTimeout(() => flow.fitView({ ...FIT, duration: calmly() }), 60);
  };

  // Moves the view only when the item can't be seen, and no further than it
  // takes.
  const reveal = (id: string, sideways = false) => {
    const pane = paneOf();
    if (!pane || !topology().nodes.some((node) => node.id === id)) return;
    const { x, y, width, height } = flow.getNodesBounds([id]);
    const at = flow.getViewport();
    const into = (start: number, size: number, room: number, margin: number) => {
      if (start < 0) return margin - start;
      return start + size > room ? room - margin - start - size : 0;
    };
    const right = into(x * at.zoom + at.x, width * at.zoom, pane.clientWidth, 40);
    // More above, for the bar on a selection.
    const down = sideways
      ? 0
      : into(y * at.zoom + at.y, height * at.zoom, pane.clientHeight, 72);
    if (!right && !down) return;
    if (at.zoom < 0.6 && !sideways) {
      flow.setCenter(x + width / 2, y + height / 2, {
        zoom: 0.6,
        duration: calmly(),
      });
      return;
    }
    flow.setViewport(
      { x: at.x + right, y: at.y + down, zoom: at.zoom },
      { duration: calmly() },
    );
  };

  // Opening or closing the run resizes the canvas. If everything was in view
  // it still is, and otherwise the middle stays in the middle.
  const showRun = (show: boolean) => {
    const pane = paneOf();
    if (!pane) return topology().setShowRun(show);
    const { clientWidth: width, clientHeight: height } = pane;
    const seen = flow.getViewport();
    const all = getViewportForBounds(
      flow.getNodesBounds(flow.getNodes()),
      width,
      height,
      FIT.minZoom,
      FIT.maxZoom,
      FIT.padding,
    );
    const whole =
      Math.abs(all.zoom - seen.zoom) < 0.01 &&
      Math.hypot(all.x - seen.x, all.y - seen.y) < 4;
    topology().setShowRun(show);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (whole) {
          flow.fitView({ ...FIT, duration: calmly() });
          return;
        }
        const down = (pane.clientHeight - height) / 2;
        if (down) flow.setViewport({ ...seen, y: seen.y + down });
      }),
    );
  };

  const middle = (): Point => {
    const box = paneOf()?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return flow.screenToFlowPosition({
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    });
  };

  return {
    edit,
    select,
    selectAll: () => select(topology().nodes.map((node) => node.id)),
    reveal,
    showAll,
    toggleRun: () => showRun(!topology().showRun),
    // Everything but the canvas goes, or comes back.
    toggleFocus: () => {
      select([]);
      showRun(!topology().showRun);
    },
    goTo: ({ kind, id }: Target) => {
      if (kind === "node") {
        select([id]);
        reveal(id);
        return;
      }
      select([], [id]);
      const edge = topology().edges.find((item) => item.id === id);
      if (edge) reveal(edge.target);
    },
    addComponent: (
      component: ComponentDef,
      place: { at?: Point; after?: string } = {},
    ) => {
      const { preset } = lookOf({
        componentId: component.id,
        category: component.category,
      });
      const chosen = topology().nodes.filter((n) => n.selected && isPart(n));
      // Traffic comes first, so it never follows something else.
      const after =
        place.after ??
        (!place.at && chosen.length === 1 && preset !== "client"
          ? chosen[0].id
          : undefined);
      const size = cardOf(preset);
      select([topology().addComponent(component, { size, at: place.at, after })]);
      showAll();
    },
    addNote: (at?: Point) => {
      const { x, y } = at ?? middle();
      const from = { x: x - NOTE_WIDTH / 2, y: y - 48 };
      const { nodes } = topology();
      const taken = nodes.filter((n) => !n.parentId).map((n) => boxOf(n, nodes));
      const size = { width: NOTE_WIDTH, height: 96 };
      const spot = at ? from : freeSpot(from, size, taken);
      const id = topology().addNote(spot, NOTE_WIDTH);
      select([id]);
      // Hidden until it is measured, and then it can take the keyboard.
      setTimeout(() => {
        topology().write(id);
        if (!at) reveal(id);
      }, 60);
    },
    addGroup: () => {
      const around = topology()
        .nodes.filter((node) => node.selected)
        .map((node) => node.id);
      const { x, y } = middle();
      const at = { x: x - 160, y: y - 110 };
      select([topology().addGroup({ around, at })]);
    },
    addTemplate: (template: Template) => {
      topology().insertTemplate(template);
      showAll();
    },
    insert: (nodes: AppNode[], edges: AppEdge[]) => {
      topology().insertTopology(nodes, edges);
      showAll();
    },
    replace: (nodes: AppNode[], edges: AppEdge[]) => {
      topology().replaceTopology(nodes, edges);
      showAll();
    },
    duplicate: () => {
      const copies = topology()
        .nodes.filter((node) => node.selected)
        .map((node) => topology().duplicateNode(node.id))
        .filter((id) => id !== null);
      if (copies.length) select(copies);
    },
    remove: () => topology().deleteSelection(),
    tidy: async () => {
      await topology().tidyLayout();
      showAll();
    },
    undo: () => store.temporal.getState().undo(),
    redo: () => store.temporal.getState().redo(),
  };
}

export type DiagramActions = ReturnType<typeof createActions>;

const DiagramActionsContext = createContext<DiagramActions | null>(null);

// Needs a TopologyProvider and a ReactFlowProvider around it.
export function DiagramActionsProvider({ children }: { children: ReactNode }) {
  const store = useTopologyStoreApi();
  const flow = useReactFlow<AppNode, AppEdge>();
  const { optionsStore } = useReactFlowStoreApi();
  const actions = useMemo(
    () => createActions(store, flow, () => optionsStore.getState().domNode),
    [store, flow, optionsStore],
  );
  return (
    <DiagramActionsContext value={actions}>{children}</DiagramActionsContext>
  );
}

export function useDiagram() {
  const actions = use(DiagramActionsContext);
  if (!actions) throw new Error("This needs a DiagramActionsProvider around it.");
  return actions;
}
