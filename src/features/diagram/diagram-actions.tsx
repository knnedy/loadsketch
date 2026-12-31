"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import {
  getViewportForBounds,
  useReactFlow,
  useReactFlowStoreApi,
  type ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import { componentCatalog, type ComponentDef } from "@/lib/catalog/components";
import type { Template } from "@/lib/catalog/templates";
import { nextTry } from "@/lib/catalog/tries";
import { BAR, FIT, LINE, ROW, READABLE, READING, startView, type Padding } from "@/lib/fit-view";
import type { Target } from "@/lib/simulation/findings";
import { designsIn } from "@/lib/topology/designs";
import { cardOf, CLIENT, isNote, isPart, lookOf } from "@/lib/topology/kinds";
import { entryOf, sends } from "@/lib/topology/entry";
import { arrange, arrangementsFor, type Arrangement } from "@/lib/topology/arrange";
import { boundsOf, boxOf, freeSpot, isGroup, spotOutside, type Point } from "@/lib/topology/placement";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { createClipboard } from "./clipboard";
import { followedIn } from "./store/followed";
import { useTopologyStoreApi } from "./store/topology-provider";
import type { NodeConfigPatch } from "./store/types";
import type { TopologyStore } from "./store/topology-store";

const SAME_EDIT_MS = 800;
const NOTE_WIDTH = 240;
// The results on the left and the settings on the right, with their margins.
const RESULTS = 376;
const SETTINGS = 384;
// Narrower than this is a phone.
const PHONE = 640;
// Room kept beside a new component for the next one.
const NEXT = 260;
// How far a copy lies from what it was copied from.
const ASIDE = 32;
// Closer than this shows no more of what is selected.
const CLOSE = 1.5;
// How much larger the cards must get before a run moves the view.
const WORTH_MOVING = 1.15;

const calmly = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;

// Edits with the same key in quick succession are one step to undo. A drag is
// one however long it takes, so each has a key of its own.
function createEditor(store: TopologyStore) {
  let last = { key: "", at: 0 };
  return (key: string, change: () => void, drag = false) => {
    const now = Date.now();
    const same = last.key === key && (drag || now - last.at < SAME_EDIT_MS);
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

  const wide = () => (paneOf()?.clientWidth ?? 0) >= 1000;
  const phone = () => (paneOf()?.clientWidth ?? PHONE) < PHONE;
  const beside = () => ({
    left: wide() && topology().running && topology().showRun ? RESULTS : 0,
    right:
      wide() &&
      (topology().edges.some((edge) => edge.selected) ||
        topology().nodes.some(
          (n) => n.selected && !isNote(n) && n.id !== topology().placed,
        ))
        ? SETTINGS
        : 0,
  });
  const padding = ({ left, right } = beside()): Padding => ({
    ...FIT.padding,
    // Between two panels every bit of width counts.
    ...(left > 0 && { left: `${left + (right ? 8 : 24)}px` as const }),
    ...(right > 0 && { right: `${right + (left ? 8 : 24)}px` as const }),
    ...(right > 0 && !left && { left: "40px" as const }),
  });

  // Where the view would be to show everything between what is open. A run
  // leaves the notes out only if that makes the cards clearly larger.
  // While one of several designs is tested, only that one counts.
  const tested = <Item extends { id: string }>(nodes: Item[]) =>
    nodes.filter(({ id }) => !topology().aside.has(id));
  // The rows above the bar of a run: which design it is, and what to try.
  const rows = () => {
    const { nodes, edges, running } = topology();
    if (!running) return 0;
    return Number(nextTry(tested(nodes)) !== null) + Number(designsIn(nodes, edges).length > 0);
  };
  const wholeView = (open = beside(), notes = !topology().running, lines = rows()) => {
    const pane = paneOf();
    if (!pane) return null;
    const nodes = tested(flow.getNodes());
    const system = nodes.filter((node) => !isNote(node));
    const cards = flow.getNodesBounds(system);
    const around = (nodes: AppNode[]) => {
      const bounds = flow.getNodesBounds(nodes);
      const { clientWidth: width, clientHeight: height } = pane;
      const into = (space: Padding) =>
        getViewportForBounds(bounds, width, height, FIT.minZoom, FIT.maxZoom, space);
      const view = into(padding(open));
      // Makes room for those rows only if they would lie over a card.
      const taken = LINE + (lines - 1) * ROW;
      const under = view.y + (cards.y + cards.height) * view.zoom > height - taken;
      return lines && under ? into({ ...padding(open), bottom: `${taken}px` }) : view;
    };
    const all = around(nodes);
    if (notes || !system.length || system.length === nodes.length) return all;
    const larger = around(system);
    return larger.zoom > all.zoom * WORTH_MOVING ? larger : all;
  };

  // On its way somewhere, the view counts as being there already. What is seen
  // halfway is no place to come back to.
  let heading: { view: Viewport; until: number } | null = null;
  const headFor = (view: Viewport) => {
    // Only counts when the view never gets there, because someone moved it.
    return (heading = { view, until: performance.now() + 1000 });
  };
  const destination = () =>
    heading && performance.now() < heading.until ? heading.view : flow.getViewport();
  const glide = async (view: Viewport, duration = calmly()) => {
    const to = headFor(view);
    await flow.setViewport(view, { duration });
    if (heading === to) heading = null;
    return true;
  };

  const zoom = (closer: () => Promise<boolean>) => {
    heading = null;
    void closer();
  };

  const isAt = (view: Viewport | null, now: Viewport) => {
    return (
      !!view &&
      Math.abs(view.zoom - now.zoom) < 0.01 &&
      Math.hypot(view.x - now.x, view.y - now.y) < 4
    );
  };

  const isWhole = (open = beside(), now = destination()) =>
    // A suggestion can have come or gone since.
    [0, 1, 2].some((lines) =>
      [true, false].some((notes) => isAt(wholeView(open, notes, lines), now)),
    );

  const showAll = (notes?: boolean) => {
    // Waits for React Flow to measure what was just added.
    setTimeout(() => {
      const view = wholeView(beside(), notes);
      if (view) void glide(view);
    }, 60);
  };

  // A narrow window can't show a whole design at a size anyone can read, so it
  // opens where the traffic starts.
  const showStart = (moving = true) => {
    const pane = paneOf();
    const { nodes } = topology();
    const parts = tested(nodes.filter(isPart)).map((node) => boxOf(node, nodes));
    if (!pane || !parts.length) return showAll();
    const first = parts.reduce((a, b) => (b.x < a.x ? b : a));
    const size = { width: pane.clientWidth, height: pane.clientHeight };
    const view = startView(flow.getNodesBounds(tested(flow.getNodes())), first, size);
    void glide(view, moving ? calmly() : 0);
  };
  const tooSmall = () => {
    return phone() && (wholeView()?.zoom ?? 1) < READABLE;
  };
  const showNewDesign = () =>
    void setTimeout(() => (tooSmall() ? showStart() : showAll()), 60);

  // The nodes that are selected, or both ends of a link.
  const chosen = () => {
    const { nodes, edges } = topology();
    const link = edges.find((edge) => edge.selected);
    const ids = nodes.filter((node) => node.selected).map((node) => node.id);
    return ids.length || !link ? ids : [link.source, link.target];
  };

  // Closer to what is selected, or further away if it doesn't fit.
  const showChosen = () => {
    const pane = paneOf();
    const ids = chosen();
    if (!pane || !ids.length) return;
    const { clientWidth: width, clientHeight: height } = pane;
    const view = getViewportForBounds(flow.getNodesBounds(ids), width, height, FIT.minZoom, CLOSE, padding());
    void glide(view);
  };

  // Puts what is selected in the middle of what a sheet leaves free.
  const revealAbove = (covered: number) => {
    const pane = paneOf();
    const ids = chosen();
    if (!pane || !ids.length) return;
    const view = getViewportForBounds(
      flow.getNodesBounds(ids),
      pane.clientWidth,
      pane.clientHeight - covered,
      FIT.minZoom,
      Math.max(flow.getZoom(), READING),
      // More above, for the bar on a selection and the headline of a run.
      { x: "16px", top: topology().running ? "124px" : "68px", bottom: "20px" },
    );
    return glide(view);
  };

  // Moves the view only when the item can't be seen, and no further than it
  // takes. Says when it is there.
  const reveal = (id: string | string[], sideways = false, after = 40) => {
    const pane = paneOf();
    const ids = [id].flat();
    if (!pane || !topology().nodes.some((node) => ids.includes(node.id))) return;
    const { x, y, width, height } = flow.getNodesBounds(ids);
    const at = flow.getViewport();
    const into = (start: number, size: number, room: number, margin: number) => {
      if (start < 0) return Math.min(margin, 72) - start;
      return start + size > room - 24 ? room - margin - start - size : 0;
    };
    const { left, right: settings } = beside();
    const right = into(
      x * at.zoom + at.x - left,
      width * at.zoom,
      pane.clientWidth - left - settings,
      after,
    );
    // More above, for the bar on a selection.
    const down = sideways
      ? 0
      : into(y * at.zoom + at.y, height * at.zoom, pane.clientHeight - BAR, 72);
    if (!right && !down) return;
    if (at.zoom < 0.6 && !sideways) {
      heading = null;
      return flow.setCenter(x + width / 2, y + height / 2, {
        zoom: 0.6,
        duration: calmly(),
      });
    }
    return glide({ x: at.x + right, y: at.y + down, zoom: at.zoom });
  };

  // The results cover part of the canvas. If the whole diagram was in view it
  // still is afterwards, and otherwise the view stays where it was.
  const keepWhole = (change: () => void) => {
    const open = beside();
    const whole = isWhole(open) || isWhole({ ...open, right: 0 });
    change();
    const next = whole && wholeView();
    // Better covered than too small to read.
    if (next && next.zoom >= Math.min(READABLE, destination().zoom)) {
      headFor(next);
      showAll();
    }
  };

  // Settings opened in a run, with the results on the other side. False when
  // the whole diagram can't be in view between them.
  const fitBetween = () => {
    const pane = paneOf();
    const open = beside();
    if (!pane || !topology().running || !open.right) return false;
    // Opened right after the results, it may be making room for both already.
    const whole = isWhole({ ...open, right: 0 }) || isWhole(open);
    // Two panels leave too little of the design, so the results become a line.
    if (open.left) topology().setShowRun(false);
    if (!whole) return false;
    const next = wholeView();
    if (!next || next.zoom < READABLE) return false;
    return glide(next);
  };

  // They closed again, and the diagram is still where it made room for them.
  const fitAgain = () => {
    const there = isWhole({ ...beside(), right: SETTINGS });
    if (there) showAll();
    return there;
  };

  const toggleResults = () =>
    keepWhole(() => topology().setShowRun(!topology().showRun));

  // Building never changes the zoom. The first component starts on the left
  // at full size, and the view follows only when one lands out of sight.
  const showNew = (id: string, first: boolean) => {
    const pane = paneOf();
    if (!pane) return;
    if (!first) return reveal(id, false, wide() ? NEXT : 40);
    const { x, y, width, height } = flow.getNodesBounds([id]);
    const start = (pane.clientWidth - width) / (wide() ? 4 : 2);
    flow.setViewport({
      x: start - x,
      y: (pane.clientHeight - BAR - height) / 2 - y,
      zoom: 1,
    });
  };

  const middle = (): Point => {
    const box = paneOf()?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return flow.screenToFlowPosition({
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    });
  };

  // Copies are selected, so they can be moved at once. One alone keeps its
  // settings closed, like a new component.
  const showCopies = (ids: string[]) => {
    const made = new Set(ids);
    const top = topology().nodes.filter((node) => made.has(node.id) && !made.has(node.parentId ?? ""));
    select(top.map((node) => node.id));
    const only = top.length === 1 ? top[0].id : null;
    store.setState({ placed: only, last: only });
    // Waits for React Flow to measure them.
    setTimeout(() => {
      const pane = paneOf();
      if (!pane) return;
      const { width, height } = flow.getNodesBounds(ids);
      const zoom = flow.getZoom();
      const { left, right } = beside();
      const fits =
        width * zoom < pane.clientWidth - left - right - 80 &&
        height * zoom < pane.clientHeight - BAR - 72;
      if (fits) void reveal(ids);
      else showChosen();
    }, 60);
  };

  // What is in a selected group moves with it.
  const toArrange = () => {
    const { nodes } = topology();
    const ids = new Set(nodes.filter((node) => node.selected).map((node) => node.id));
    return nodes
      .filter((node) => ids.has(node.id) && !ids.has(node.parentId ?? ""))
      .map((node) => ({ id: node.id, ...boxOf(node, nodes) }));
  };

  return {
    ...createClipboard(store, {
      middle,
      show: showCopies,
      start: (nodes, edges) => {
        topology().insertTopology(nodes, edges);
        showNewDesign();
      },
    }),
    arrangements: () => arrangementsFor(toArrange()),
    arrange: (how: Arrangement) => topology().moveNodes(arrange(toArrange(), how)),
    zoomIn: () => zoom(flow.zoomIn),
    zoomOut: () => zoom(flow.zoomOut),
    showChosen,
    edit,
    select,
    selectAll: () => select(topology().nodes.map((node) => node.id)),
    reveal,
    revealAbove,
    fitBetween,
    fitAgain,
    destination,
    glide,
    showAll: () => showAll(true),
    showStart: () => showStart(),
    showTested: showNewDesign,
    // Everywhere else a diagram opens whole.
    openSmall: () => tooSmall() && showStart(false),
    // What is on screen now, not where it is going.
    isWhole: () => isWhole(beside(), flow.getViewport()),
    toggleRun: () => {
      keepWhole(() => store.setState((s) => ({ running: !s.running, showRun: false, library: null })));
      // One of several designs, so the view goes to that one.
      if (topology().running && topology().aside.size) return showNewDesign();
      // A phone was at one part of it, and a run is about all of it.
      if (!phone() || !topology().running) return;
      select([]);
      if (!tooSmall()) showAll();
    },
    toggleResults,
    // The settings and the results go, or come back.
    toggleFocus: () => {
      const { nodes, edges, running, showRun } = topology();
      const settings = [...nodes, ...edges].some((item) => item.selected);
      select([]);
      if (running && (showRun || !settings)) toggleResults();
    },
    goTo: ({ kind, id }: Target) => {
      // On a phone the results would lie over it.
      if (phone()) topology().setShowRun(false);
      if (kind === "node") {
        select([id]);
        reveal(id);
        return;
      }
      select([], [id]);
      const edge = topology().edges.find((item) => item.id === id);
      if (edge) void reveal(edge.target);
    },
    addComponent: (
      component: ComponentDef,
      place: { at?: Point; after?: string } = {},
    ) => {
      const { preset } = lookOf({
        componentId: component.id,
        category: component.category,
      });
      // Traffic comes first, so it never follows something else.
      const follows = place.at || preset === "client" ? undefined : followedIn(topology());
      const after = place.after ?? follows;
      const size = cardOf(preset);
      const first = topology().nodes.length === 0 && !place.at;
      const id = topology().addComponent(component, { size, at: place.at, after, guessed: !place.after && !!after });
      select([id]);
      store.setState({ placed: id, last: id });
      // Waits for React Flow to measure it.
      setTimeout(() => showNew(id, first), 60);
    },
    // Lets traffic in where the design starts, from a client that is there or a
    // new one. With only clients, someone has to choose what comes next.
    letTrafficIn: () => {
      const { nodes, edges, onConnect } = topology();
      const entry = entryOf(nodes, edges);
      const client = nodes.find(sends);
      if (!entry) {
        store.setState({ running: false, library: { tab: "components", after: client?.id } });
        return;
      }
      if (client) onConnect({ source: client.id, target: entry.id, sourceHandle: null, targetHandle: null });
      else {
        const component = componentCatalog.find(({ id }) => id === "client")!;
        topology().addComponent(component, { size: CLIENT, before: entry.id });
      }
      showAll();
    },
    // Part of a fix, so nothing is selected and the whole design stays in view.
    putBefore: (component: ComponentDef, id: string, links: string[], config: NodeConfigPatch) => {
      const { preset } = lookOf({ componentId: component.id, category: component.category });
      const added = topology().putBefore(component, id, links, cardOf(preset), config);
      showAll();
      return added;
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
    takeOut: (id: string) => {
      const { nodes, reparentNode } = topology();
      const node = nodes.find((item) => item.id === id);
      if (!node?.parentId) return;
      reparentNode(id, null, spotOutside(node, nodes));
      setTimeout(() => reveal(id), 60);
    },
    addTemplate: (template: Template, instead = false) => {
      topology().insertTemplate(template, instead);
      showNewDesign();
    },
    insert: (nodes: AppNode[], edges: AppEdge[]) => {
      topology().insertTopology(nodes, edges);
      showNewDesign();
    },
    replace: (nodes: AppNode[], edges: AppEdge[]) => {
      topology().replaceTopology(nodes, edges);
      showNewDesign();
    },
    duplicate: () => {
      const { nodes, copyNodes } = topology();
      const originals = nodes.filter((node) => node.selected);
      if (!originals.length) return;
      // A group beside itself would hide what is in it, so its copy goes below.
      const { x, y, width, height } = boundsOf(originals.map((node) => boxOf(node, nodes)));
      const taken = nodes.filter((node) => !node.parentId).map((node) => boxOf(node, nodes));
      const by = originals.some(isGroup)
        ? { x: 0, y: freeSpot({ x, y }, { width, height }, taken).y - y }
        : { x: ASIDE, y: ASIDE };
      const copies = copyNodes(originals.map((node) => node.id), by);
      showCopies([...copies.values()]);
    },
    remove: () => topology().deleteSelection(),
    tidy: () => {
      topology().tidyLayout();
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
