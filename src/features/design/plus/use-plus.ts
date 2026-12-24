"use client";

import { createContext, use, useEffect, useMemo, useState } from "react";
import {
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
} from "@xyflow/react";
import type { ComponentDef } from "@/lib/catalog/components";
import { STEADY, type LoadProfile } from "@/lib/simulation/load-profile";
import type { NodeOverrides } from "@/lib/simulation/presets";
import { isConnectionValid } from "@/lib/topology/connection";
import {
  inputOf,
  recordRun,
  sceneLinks,
  SECONDS,
  type LinkEdge,
  type PartNode,
  type Run,
  type RunInput,
} from "../scene";
import { comfortableCapacity, findingsOf } from "./findings";
import {
  CARD,
  isPart,
  linkBetween,
  partFrom,
  sizeOf,
  startingNodes,
  type PlusNode,
  type PlusPartNode,
} from "./system";

export const SPEEDS = [1, 5, 20] as const;
// Just before the spike, so the first thing people see is the change.
const START = 45;
const UNDO_LIMIT = 50;
const SAME_EDIT_MS = 800;

// Only called from event handlers.
const timeNow = () => Date.now();

export type Shape = LoadProfile["kind"];
export interface Load {
  shape: Shape;
  factor: number;
  startS: number;
  durationS: number;
}

export function profileOf({ shape, factor, startS, durationS }: Load): LoadProfile {
  switch (shape) {
    case "constant":
      return STEADY;
    case "spike":
      return { kind: "spike", startS, durationS, factor };
    case "step":
      return { kind: "step", startS, factor };
    case "ramp":
      return { kind: "ramp", startS, durationS, from: 1, to: factor };
  }
}

interface Snapshot {
  nodes: PlusNode[];
  edges: LinkEdge[];
}
interface History {
  past: Snapshot[];
  future: Snapshot[];
  // The edit being made, so dragging a slider is one step to undo.
  last: { key: string; at: number } | null;
}

function useRecording(input: string, load: Load) {
  return useMemo(
    () => recordRun(JSON.parse(input) as RunInput, profileOf(load)),
    [input, load],
  );
}

function useFindings(run: Run, names: string) {
  return useMemo(
    () => findingsOf(run, new Map(JSON.parse(names) as [string, string][])),
    [run, names],
  );
}

export function usePlus(tall: boolean) {
  const [nodes, setNodes, onNodesChange] = useNodesState<PlusNode>(
    useState(() => startingNodes(tall))[0],
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(sceneLinks);
  const [history, setHistory] = useState<History>({
    past: [],
    future: [],
    last: null,
  });
  const [load, setLoad] = useState<Load>({
    shape: "spike",
    factor: 3,
    startS: 60,
    durationS: 120,
  });
  const [second, setSecond] = useState(START);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(5);
  const [fixed, setFixed] = useState<{ id: string; text: string } | null>(null);

  const parts = nodes.filter(isPart);
  // Moving a component changes nothing the engine reads, so the run is
  // recorded again only when this text changes.
  const input = JSON.stringify(inputOf(parts as PartNode[], edges));
  const run = useRecording(input, load);
  const labels = new Map(parts.map((node) => [node.id, node.data.label]));
  const findings = useFindings(run, JSON.stringify([...labels]));

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSecond((now) => (now >= SECONDS ? 1 : now + 1));
    }, 1000 / speed);
    return () => clearInterval(timer);
  }, [playing, speed]);

  // Call before a change. Edits with the same key in quick succession are one
  // step to undo.
  function remember(key: string) {
    const now = timeNow();
    const { last } = history;
    const same = last?.key === key && now - last.at < SAME_EDIT_MS;
    setHistory(({ past, future }) => ({
      past: same ? past : [...past, { nodes, edges }].slice(-UNDO_LIMIT),
      future: same ? future : [],
      last: { key, at: now },
    }));
    setFixed(null);
  }

  function travel(from: "past" | "future", to: "past" | "future") {
    const snapshot = history[from].at(-1);
    if (!snapshot) return;
    setHistory({
      ...history,
      [from]: history[from].slice(0, -1),
      [to]: [...history[to], { nodes, edges }],
      last: null,
    });
    setNodes(snapshot.nodes);
    setEdges(snapshot.edges);
    setFixed(null);
  }

  const patch = (id: string, data: Partial<PlusPartNode["data"]>) =>
    setNodes((all) =>
      all.map((node) =>
        node.id === id && isPart(node)
          ? { ...node, data: { ...node.data, ...data } }
          : node,
      ),
    );
  const configure = (id: string, config: NodeOverrides) => {
    remember(`${id}:${Object.keys(config).join()}`);
    const node = parts.find((item) => item.id === id)!;
    patch(id, { config: { ...node.data.config, ...config } });
  };
  const select = (id: string | null) => {
    setNodes((all) =>
      all.map((node) =>
        !!node.selected === (node.id === id)
          ? node
          : { ...node, selected: node.id === id },
      ),
    );
    setEdges((all) =>
      all.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
    );
  };
  const chosen = parts.filter((node) => node.selected);
  const selected = chosen.length === 1 ? chosen[0] : null;

  const placeOf = (node: PlusPartNode) => {
    const parent = nodes.find((item) => item.id === node.parentId)?.position;
    return {
      x: node.position.x + (parent?.x ?? 0),
      y: node.position.y + (parent?.y ?? 0),
      ...sizeOf(node.data.preset),
    };
  };
  // The first place that touches nothing, looking along the next row or column.
  function freeSpot(from: { x: number; y: number }) {
    const margin = 24;
    const taken = parts.map(placeOf);
    const spot = { ...from };
    const hits = () =>
      taken.some(
        (box) =>
          spot.x < box.x + box.width + margin &&
          box.x < spot.x + CARD.width + margin &&
          spot.y < box.y + box.height + margin &&
          box.y < spot.y + CARD.height + margin,
      );
    while (hits()) {
      if (tall) spot.x += CARD.width + margin;
      else spot.y += CARD.height + margin;
    }
    return spot;
  }

  const showProblemAt = (id: string, at: number) => {
    setPlaying(false);
    setSecond(at);
    select(id);
  };

  return {
    tall,
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    remember,
    connect: (link: Connection) => {
      if (!isConnectionValid(link, edges)) return;
      remember("connect");
      setEdges((all) =>
        addEdge<LinkEdge>({ ...link, type: "link", data: { share: 1 } }, all),
      );
    },
    setShare: (id: string, share: number) => {
      remember(`${id}:share`);
      setEdges((all) =>
        all.map((edge) => (edge.id === id ? { ...edge, data: { share } } : edge)),
      );
    },
    parts,
    labels,
    select,
    selected,
    configure,
    rename: (id: string, label: string) => {
      remember(`${id}:name`);
      patch(id, { label });
    },
    // A new component goes next to the selected one, already connected.
    add: (component: ComponentDef) => {
      remember("add");
      const data = partFrom(component);
      const id = `new-${crypto.randomUUID()}`;
      const after = data.preset === "client" ? null : selected;
      const boxes = parts.map(placeOf);
      const position = after
        ? (() => {
            const box = placeOf(after);
            return freeSpot(
              tall
                ? { x: box.x, y: box.y + box.height + 48 }
                : { x: box.x + box.width + 64, y: box.y },
            );
          })()
        : freeSpot({
            x: boxes.length ? Math.min(...boxes.map((box) => box.x)) : 0,
            y: boxes.length
              ? Math.max(...boxes.map((box) => box.y + box.height)) + 64
              : 0,
          });
      setNodes((all) => [
        ...all.map((node) => ({ ...node, selected: false }) as PlusNode),
        { id, type: "part", position, data, selected: true },
      ]);
      if (after) setEdges((all) => [...all, linkBetween(after.id, id)]);
    },
    remove: (id: string) => {
      remember("remove");
      setNodes((all) => all.filter((node) => node.id !== id));
      setEdges((all) =>
        all.filter((edge) => edge.source !== id && edge.target !== id),
      );
    },
    fix: (id: string) => {
      const before = run.configs.find((config) => config.id === id)!;
      const capacity = comfortableCapacity(id, JSON.parse(input), profileOf(load));
      const name = labels.get(id);
      if (capacity) {
        configure(id, { capacity });
        const each = before.instances > 1 ? " each" : "";
        const [old, next] = [before.capacity, capacity].map((value) =>
          value.toLocaleString("en"),
        );
        setFixed({ id, text: `${name} now handles ${next}/s${each}, was ${old}/s. That leaves some room.` });
      } else {
        setFixed({ id, text: `More capacity alone doesn't fix ${name}.` });
      }
    },
    fixed,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => travel("past", "future"),
    redo: () => travel("future", "past"),
    load,
    setLoad,
    run,
    findings,
    frame: run.frames[second - 1],
    second,
    playing,
    toggle: () => setPlaying(!playing),
    speed,
    setSpeed,
    seek: (value: number) => {
      setPlaying(false);
      setSecond(value);
    },
    showProblemAt,
  };
}

export type Plus = ReturnType<typeof usePlus>;

export const PlusContext = createContext<Plus | null>(null);

export function usePlusContext() {
  const plus = use(PlusContext);
  if (!plus) throw new Error("This needs a PlusContext around it.");
  return plus;
}
