"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Position } from "@xyflow/react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { drawLink } from "@/lib/edge-routing/draw-link";
import type { Rect } from "@/lib/edge-routing/route-edge";
import { roundedPath, type RoutedPath } from "@/lib/edge-routing/route-path";
import { CARD } from "@/lib/topology/kinds";
import type { AppNode } from "@/lib/topology/types";

const MAX_PARENT_DEPTH = 16;

function sizeOf(node: AppNode) {
  const styleWidth =
    typeof node.style?.width === "number" ? node.style.width : undefined;
  const styleHeight =
    typeof node.style?.height === "number" ? node.style.height : undefined;
  return {
    width: node.measured?.width ?? node.width ?? styleWidth ?? CARD.width,
    height:
      node.measured?.height ?? node.height ?? styleHeight ?? CARD.height,
  };
}

interface Surroundings {
  // Components and notes, which links go around.
  obstacles: Rect[];
  // Groups, which links only cross if they have to.
  groups: { id: string; rect: Rect }[];
  parents: Record<string, string>;
}

const NOTHING: Surroundings = { obstacles: [], groups: [], parents: {} };

// As text, this only changes when a box moves, resizes or changes group.
function surroundingsOf(nodes: AppNode[]): string {
  const byId = new Map(nodes.map((node) => [node.id, node]));

  function absolutePosition(node: AppNode) {
    let x = node.position.x;
    let y = node.position.y;
    let parent = node.parentId ? byId.get(node.parentId) : undefined;
    for (let depth = 0; parent && depth < MAX_PARENT_DEPTH; depth++) {
      x += parent.position.x;
      y += parent.position.y;
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    return { x, y };
  }

  const found: Surroundings = { obstacles: [], groups: [], parents: {} };
  for (const node of nodes) {
    const { x, y } = absolutePosition(node);
    const { width, height } = sizeOf(node);
    const rect = {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
    };
    if (node.type === "group-container") found.groups.push({ id: node.id, rect });
    else found.obstacles.push(rect);
    if (node.parentId) found.parents[node.id] = node.parentId;
  }
  return JSON.stringify(found);
}

const SurroundingsContext = createContext<Surroundings>(NOTHING);

export function EdgeRoutesProvider({ children }: { children: ReactNode }) {
  const signature = useTopologyStore((s) => surroundingsOf(s.nodes));
  const surroundings = useMemo<Surroundings>(() => JSON.parse(signature), [signature]);

  return (
    <SurroundingsContext.Provider value={surroundings}>{children}</SurroundingsContext.Provider>
  );
}

export interface EdgeRouteParams {
  source: string;
  target: string;
  sourceX: number;
  sourceY: number;
  sourcePosition: Position;
  targetX: number;
  targetY: number;
  targetPosition: Position;
}

export function useEdgeRoute({
  source,
  target,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
}: EdgeRouteParams): RoutedPath {
  const { obstacles, groups, parents } = useContext(SurroundingsContext);

  return useMemo(() => {
    const areas = groups
      .filter(({ id }) => id !== parents[source] && id !== parents[target])
      .map(({ rect }) => rect);
    const ends = { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition };
    return roundedPath(drawLink(ends, obstacles, areas));
  }, [
    source,
    target,
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    obstacles,
    groups,
    parents,
  ]);
}
