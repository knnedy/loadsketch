"use client";

import {
  createContext,
  use,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  EdgeChangeset,
  getViewportForBounds,
  NodeChangeset,
  useReactFlow,
} from "@xyflow/react";
import { useStore } from "zustand";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import type { TopologyStore } from "@/features/diagram/store/topology-store";
import type { ComponentDef } from "@/lib/catalog/components";
import type { Template } from "@/lib/catalog/templates";
import { fromTopology } from "@/lib/simulation/from-topology";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import { resolveGraph } from "@/lib/simulation/presets";
import type { NodeFrame, SimNode } from "@/lib/simulation/types";
import { boxOf, freeSpot, type Point } from "@/lib/topology/placement";
import { analyzeReadiness } from "@/lib/topology/readiness";
import type { AppEdge, AppNode, TopologyNodeData } from "@/lib/topology/types";
import { findingsOf, type Target } from "@/lib/simulation/findings";
import { cardOf, FIT, isPart, lookOf } from "@/lib/topology/kinds";
import { createPlayback, type Playback } from "./playback";
import { findSize, recordRun } from "@/lib/simulation/recording";
import { SECONDS, type Outage } from "@/lib/simulation/run-settings";
import { SPIKE } from "@/lib/topology/sample";

const SAME_EDIT_MS = 800;
const OUTAGE_SECONDS = 60;
// The old cards were smaller, so template positions are spread out to fit.
const TEMPLATE_SPREAD = 1.4;

// Only called from event handlers.
const timeNow = () => Date.now();
const calmly = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;

// Edits with the same key in quick succession are one step to undo.
function createEditor(store: TopologyStore) {
  let last = { key: "", at: 0 };
  return (key: string, change: () => void) => {
    const now = timeNow();
    const same = last.key === key && now - last.at < SAME_EDIT_MS;
    last = { key, at: now };
    const history = store.temporal.getState();
    if (same) history.pause();
    change();
    if (same) history.resume();
  };
}

// Selection is React Flow's own flags. Changing it is never an undo step.
function selectIn(store: TopologyStore, nodeIds: string[], edgeIds: string[]) {
  const { nodes, edges, onNodesChange, onEdgesChange, syncSelection } =
    store.getState();
  const changes = (items: (AppNode | AppEdge)[], ids: string[]) =>
    items
      .filter((item) => !!item.selected !== ids.includes(item.id))
      .map(({ id }) => ({
        type: "select" as const,
        id,
        selected: ids.includes(id),
      }));
  onNodesChange(new NodeChangeset<AppNode>(changes(nodes, nodeIds)));
  onEdgesChange(new EdgeChangeset<AppEdge>(changes(edges, edgeIds)));
  syncSelection(nodeIds, edgeIds);
}

export interface Library {
  tab: "components" | "templates";
  // Where the next component goes, when a link was dropped on empty canvas.
  at?: Point;
  after?: string;
  // Closes after one pick. Opened from the rail it stays, to add several.
  once?: boolean;
}

// What the last fix did.
interface Message {
  text: string;
  changed: boolean;
}

function useWorkspaceValue(host: HTMLElement | null) {
  const store = useTopologyStoreApi();
  const flow = useReactFlow<AppNode, AppEdge>();
  const nodes = useTopologyStore((s) => s.nodes);
  const edges = useTopologyStore((s) => s.edges);
  const [playback] = useState(createPlayback);
  const [edit] = useState(() => createEditor(store));
  const [load, setLoad] = useState<LoadProfile>(SPIKE);
  const [outages, setOutages] = useState<Outage[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  // Low windows start with the run closed to one line.
  const [showRun, setShowRun] = useState(
    () => matchMedia("(min-width: 640px) and (min-height: 700px)").matches,
  );
  // The note being written in.
  const [writing, setWriting] = useState<string | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);

  // Moving a component changes nothing the engine reads, so a run is recorded
  // again only when this text changes, and never holds up typing or dragging.
  const input = useDeferredValue(
    useMemo(() => JSON.stringify(fromTopology(nodes, edges)), [nodes, edges]),
  );
  const labels = useMemo(
    () => JSON.stringify(nodes.filter(isPart).map((n) => [n.id, n.data.label])),
    [nodes],
  );
  const recorded = useDeferredValue(load);
  const down = useDeferredValue(outages);
  const run = useMemo(
    () => recordRun(resolveGraph(JSON.parse(input)), recorded, down),
    [input, recorded, down],
  );
  const names = useMemo(
    () => new Map(JSON.parse(labels) as [string, string][]),
    [labels],
  );
  const findings = useMemo(() => findingsOf(run, names), [run, names]);
  const configs = useMemo(
    () => new Map(run.graph.nodes.map((node) => [node.id, node])),
    [run],
  );
  const shape = `${input}|${labels}`;
  const readiness = useMemo(
    () => analyzeReadiness(store.getState().nodes, store.getState().edges),
    // The diagram is read from the store, and `shape` says when it matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, shape],
  );

  const actions = useMemo(() => {
    const topology = store.getState;
    const select = (nodeIds: string[], edgeIds: string[] = []) =>
      selectIn(store, nodeIds, edgeIds);
    const showAll = () =>
      // Waits for React Flow to measure what was just added.
      setTimeout(
        () => flow.fitView({ ...FIT, duration: calmly() }),
        60,
      );
    // Moves the view only when the component can't be seen, and no further than
    // it takes.
    const reveal = (id: string, sideways = false) => {
      const pane = host?.querySelector(".react-flow");
      if (!pane || !topology().nodes.some((node) => node.id === id)) return;
      const { x, y, width, height } = flow.getNodesBounds([id]);
      const at = flow.getViewport();
      const into = (start: number, size: number, room: number, margin: number) => {
        if (start < 0) return margin - start;
        return start + size > room ? room - margin - start - size : 0;
      };
      const right = into(x * at.zoom + at.x, width * at.zoom, pane.clientWidth, 40);
      // More above, for the bar on a selection.
      const down = sideways ? 0 : into(y * at.zoom + at.y, height * at.zoom, pane.clientHeight, 72);
      if (!right && !down) return;
      if (at.zoom < 0.6 && !sideways) {
        flow.setCenter(x + width / 2, y + height / 2, { zoom: 0.6, duration: calmly() });
        return;
      }
      flow.setViewport(
        { x: at.x + right, y: at.y + down, zoom: at.zoom },
        { duration: calmly() },
      );
    };
    // Opening or closing the run resizes the canvas. If everything was in view
    // it still is, and otherwise the middle stays in the middle.
    const resize = (change: () => void) => {
      const pane = host?.querySelector(".react-flow");
      if (!pane) return change();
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
      change();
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
      const box = host?.querySelector(".react-flow")?.getBoundingClientRect();
      if (!box) return { x: 0, y: 0 };
      return flow.screenToFlowPosition({
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      });
    };
    const added = (id: string) => {
      select([id]);
      setMessage(null);
      showAll();
      return id;
    };
    return {
      edit,
      select,
      selectAll: () => select(topology().nodes.map((node) => node.id)),
      reveal,
      showAll,
      dismiss: () => setMessage(null),
      goTo: ({ kind, id }: Target, second?: number) => {
        if (second) playback.getState().seek(second);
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
        const look = lookOf({ componentId: component.id, category: component.category });
        const chosen = topology().nodes.filter((n) => n.selected && isPart(n));
        // Traffic comes first, so it never follows something else.
        const after =
          place.after ??
          (!place.at && chosen.length === 1 && look.preset !== "client"
            ? chosen[0].id
            : undefined);
        const size = cardOf(look.preset);
        return added(
          topology().addComponent(component, { size, at: place.at, after }),
        );
      },
      addNote: (at?: Point) => {
        const { x, y } = at ?? middle();
        const width = 240;
        const from = { x: x - width / 2, y: y - 48 };
        const { nodes } = topology();
        const taken = nodes.filter((n) => !n.parentId).map((n) => boxOf(n, nodes));
        const spot = at ? from : freeSpot(from, { width, height: 96 }, taken);
        const id = topology().addNote(spot, width);
        select([id]);
        // Hidden until it is measured, and then it can take the keyboard.
        setTimeout(() => {
          setWriting(id);
          if (!at) reveal(id);
        }, 60);
        return id;
      },
      write: setWriting,
      addGroup: () => {
        const around = topology()
          .nodes.filter((node) => node.selected)
          .map((node) => node.id);
        const { x, y } = middle();
        const at = { x: x - 160, y: y - 110 };
        const id = topology().addGroup({ around, at });
        select([id]);
        return id;
      },
      addTemplate: (template: Template) => {
        const spread = <T extends Point>(item: T): T => ({
          ...item,
          x: item.x * TEMPLATE_SPREAD,
          y: item.y * TEMPLATE_SPREAD,
        });
        topology().insertTemplate({
          ...template,
          components: template.components.map(spread),
          notes: template.notes.map(spread),
          groups: template.groups.map((group) => ({
            ...spread(group),
            width: group.width * TEMPLATE_SPREAD,
            height: group.height * TEMPLATE_SPREAD,
          })),
        });
        setMessage(null);
        showAll();
      },
      duplicate: () => {
        const ids = topology()
          .nodes.filter((n) => n.selected && n.type !== "group-container")
          .map((n) => n.id);
        const copies = ids.map((id) => {
          topology().duplicateNode(id);
          return topology().selectedNodeId!;
        });
        if (copies.length) select(copies);
      },
      remove: () => topology().deleteSelection(),
      tidy: async () => {
        await topology().tidyLayout();
        showAll();
      },
      undo: () => {
        store.temporal.getState().undo();
        setMessage(null);
      },
      redo: () => {
        store.temporal.getState().redo();
        setMessage(null);
      },
      takeDown: (id: string) => {
        // The second on screen is the first one down, so it shows at once.
        const from = Math.min(
          playback.getState().second - 1,
          SECONDS - OUTAGE_SECONDS,
        );
        setOutages((all) => [
          ...all.filter((outage) => outage.id !== id),
          { id, from, until: from + OUTAGE_SECONDS },
        ]);
      },
      bringBack: (id: string) =>
        setOutages((all) => all.filter((outage) => outage.id !== id)),
      changeOutage: (next: Outage) =>
        setOutages((all) =>
          all.map((outage) => (outage.id === next.id ? next : outage)),
        ),
      setOutages,
      setLoad,
      openLibrary: setLibrary,
      toggleRun: () => resize(() => setShowRun((shown) => !shown)),
      // Everything but the canvas goes, or comes back.
      setFocus: (on: boolean) => {
        select([]);
        resize(() => setShowRun(!on));
      },
    };
  }, [store, flow, edit, host, playback]);

  // Servers grow by adding copies. Everything else gets more capacity.
  const fix = (id: string) => {
    const node = store.getState().nodes.find((item) => item.id === id);
    const config = configs.get(id);
    if (!node || !isPart(node) || !config) return;
    const key =
      lookOf(node.data).preset === "compute" ? "instances" : "capacity";
    const size = findSize(key, id, run.graph, recorded, down);
    const name = node.data.label;
    if (!size) {
      setMessage({
        text: `A bigger ${name} alone doesn't fix this.`,
        changed: false,
      });
      return;
    }
    edit(`fix:${id}`, () =>
      store.getState().updateNodeConfig(id, { [key]: size }),
    );
    const [old, next] = [config[key], size].map((n) => n.toLocaleString("en"));
    const each = config.instances > 1 ? " per copy" : "";
    setMessage({
      changed: true,
      text:
        key === "instances"
          ? `${name} now runs ${next} copies, was ${old}. That leaves some room.`
          : `${name} now handles ${next}/s${each}, was ${old}/s. That leaves some room.`,
    });
  };

  return {
    ...actions,
    fix,
    host,
    playback,
    run,
    names,
    configs,
    findings,
    readiness,
    load,
    outages,
    message,
    library,
    showRun,
    writing,
  };
}

export type Workspace = ReturnType<typeof useWorkspaceValue>;

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({
  host,
  children,
}: {
  // Popups open inside this element, where the design's colours apply.
  host: HTMLElement | null;
  children: ReactNode;
}) {
  const value = useWorkspaceValue(host);
  const { playback, run } = value;
  const playing = useStore(playback, (s) => s.playing) && run.frames.length > 0;
  const speed = useStore(playback, (s) => s.speed);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) playback.getState().tick();
    }, 1000 / speed);
    return () => clearInterval(timer);
  }, [playback, playing, speed]);

  // Every chart marks the present, so its place is one CSS variable.
  useEffect(() => {
    const mark = ({ second }: Playback) =>
      host?.style.setProperty("--now", `${((second - 1) / (SECONDS - 1)) * 100}%`);
    mark(playback.getState());
    return playback.subscribe(mark);
  }, [playback, host]);

  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}

export function useWorkspace() {
  const value = use(WorkspaceContext);
  if (!value) throw new Error("This needs a WorkspaceProvider around it.");
  return value;
}

export function usePlayback<T>(selector: (state: Playback) => T): T {
  return useStore(useWorkspace().playback, selector);
}

// One component at the moment being shown.
export function useNow(id: string): {
  config: SimNode | undefined;
  now: NodeFrame | undefined;
} {
  const { run, configs } = useWorkspace();
  const second = usePlayback((s) => s.second);
  return { config: configs.get(id), now: run.frames[second - 1]?.nodes[id] };
}

export function usePart(id: string) {
  return useTopologyStore((s) => {
    const node = s.nodes.find((item) => item.id === id);
    return node && isPart(node) ? (node.data as TopologyNodeData) : null;
  });
}

