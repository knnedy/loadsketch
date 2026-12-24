"use client";

import { createContext, use, useEffect, useMemo, useState } from "react";
import {
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
} from "@xyflow/react";
import type { NodeOverrides } from "@/lib/simulation/presets";
import { isConnectionValid } from "@/lib/topology/connection";
import type { DesignId } from "./designs";
import { designs } from "./designs";
import {
  findCapacity,
  inputOf,
  recordRun,
  sceneLinks,
  sceneParts,
  SECONDS,
  spikeOf,
  verdictOf,
  type LinkEdge,
  type Part,
  type PartNode,
  type RunInput,
} from "./scene";

const SPEED = 6;
// Just before the spike, so the first thing people see is the change.
const START = 48;

// On a narrow screen the diagram runs from top to bottom.
function placeOf(design: DesignId, [column, row]: [number, number], tall: boolean) {
  const { node, gap } = designs[design];
  return tall
    ? { x: row * (node.width + (design === "icons" ? 100 : 36)), y: column * (node.height + 72) }
    : { x: column * (node.width + gap.x), y: row * (node.height + gap.y) };
}

export function useEditor(design: DesignId, tall: boolean) {
  const [nodes, setNodes, onNodesChange] = useNodesState(
    sceneParts.map(
      ({ id, at, part }): PartNode => ({
        id,
        type: "part",
        position: placeOf(design, at, tall),
        data: part,
      }),
    ),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(sceneLinks);
  const [factor, setFactor] = useState(3);
  const [second, setSecond] = useState(START);
  const [playing, setPlaying] = useState(true);

  // Moving a component changes nothing the engine reads, so the run is
  // recorded again only when this text changes.
  const input = JSON.stringify(inputOf(nodes, edges));
  const run = useMemo(
    () => recordRun(JSON.parse(input) as RunInput, spikeOf(factor)),
    [input, factor],
  );
  const verdict = verdictOf(
    run,
    new Map(nodes.map((node) => [node.id, node.data.label])),
  );

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSecond((now) => (now >= SECONDS ? 1 : now + 1));
    }, 1000 / SPEED);
    return () => clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      const free =
        target === document.body ||
        (target instanceof HTMLInputElement && target.type === "range");
      if (event.key !== " " || !free) return;
      event.preventDefault();
      setPlaying((now) => !now);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const select = (id: string | null) =>
    setNodes((all) =>
      all.map((node) =>
        !!node.selected === (node.id === id)
          ? node
          : { ...node, selected: node.id === id },
      ),
    );
  const configure = (id: string, config: NodeOverrides) =>
    setNodes((all) =>
      all.map((node) =>
        node.id === id
          ? {
              ...node,
              data: { ...node.data, config: { ...node.data.config, ...config } },
            }
          : node,
      ),
    );
  const chosen = nodes.filter((node) => node.selected);

  return {
    design,
    tall,
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    connect: (link: Connection) =>
      setEdges((all) =>
        isConnectionValid(link, all)
          ? addEdge<LinkEdge>({ ...link, type: "link", data: { share: 1 } }, all)
          : all,
      ),
    select,
    selected: chosen.length === 1 ? chosen[0] : null,
    configure,
    // New components line up in a row below the diagram.
    add: (part: Part) =>
      setNodes((all) => {
        const { node, gap } = designs[design];
        const bottom = Math.max(
          0,
          ...all.map((n) => n.position.y + node.height + gap.y),
        );
        const row = all.filter((n) => n.id.startsWith("new-"));
        const last = row.at(-1);
        const id = `new-${crypto.randomUUID()}`;
        const position = last
          ? { x: last.position.x + node.width + 32, y: last.position.y }
          : { x: 0, y: bottom };
        return [
          ...all.map((n) => ({ ...n, selected: false })),
          { id, type: "part", position, data: part, selected: true },
        ];
      }),
    fix: (id: string) => {
      const capacity = findCapacity(id, JSON.parse(input), spikeOf(factor));
      if (capacity) configure(id, { capacity });
      return capacity;
    },
    factor,
    setFactor,
    run,
    verdict,
    frame: run.frames[second - 1],
    second,
    playing,
    toggle: () => setPlaying(!playing),
    seek: (value: number) => {
      setPlaying(false);
      setSecond(value);
    },
  };
}

export type Editor = ReturnType<typeof useEditor>;

export const EditorContext = createContext<Editor | null>(null);

export function useEditorContext() {
  const editor = use(EditorContext);
  if (!editor) throw new Error("This needs an EditorContext around it.");
  return editor;
}
