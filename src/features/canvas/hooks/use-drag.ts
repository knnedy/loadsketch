"use client";

import { useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { NodeChangeset } from "@xyflow/react";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { HISTORY_LIMIT } from "@/features/diagram/store/topology-store";
import { intoGroups } from "@/lib/topology/placement";
import type { AppEdge, AppNode } from "@/lib/topology/types";

type Pointer = ReactMouseEvent | MouseEvent | TouchEvent;
const NOWHERE = { x: 0, y: 0 };

// A drag is one step to undo, and drops what was dragged into the group under
// its centre, or out of the one it left. With Alt it pulls out a copy.
export function useDrag({ copies: canCopy }: { copies: boolean }) {
  const store = useTopologyStoreApi();
  const before = useRef<{ nodes: AppNode[]; edges: AppEdge[] } | null>(null);
  // Which copy moves in place of what React Flow believes is dragged.
  const copies = useRef<Map<string, string> | null>(null);
  const [copying, setCopying] = useState(false);
  const now = (id: string) => copies.current?.get(id) ?? id;

  // Alt can be pressed and let go during a drag, as often as someone likes.
  const switchTo = (copy: boolean, dragged: AppNode[]) => {
    const from = before.current;
    if (!from || copy === !!copies.current) return;
    const { nodes } = store.getState();
    const at = new Map(
      dragged.map(({ id }) => [id, nodes.find((node) => node.id === now(id))?.position]),
    );
    store.setState(from);
    copies.current = copy ? store.getState().copyNodes(at.keys(), NOWHERE) : null;
    const moving = new Map([...at].map(([id, position]) => [now(id), position]));
    store.setState({
      nodes: store.getState().nodes.map((node) => {
        const position = moving.get(node.id);
        return position ? { ...node, position, dragging: true } : node;
      }),
    });
    store.getState().select([...moving.keys()]);
    setCopying(copy);
  };

  const move = (event: Pointer, dragged: AppNode[]) =>
    switchTo(canCopy && event.altKey, dragged);

  const start = (event: Pointer, dragged: AppNode[]) => {
    if (before.current) return;
    const { nodes, edges } = store.getState();
    before.current = { nodes, edges };
    store.temporal.getState().pause();
    move(event, dragged);
  };

  const redirect = (changes: NodeChangeset<AppNode>) =>
    copies.current
      ? new NodeChangeset<AppNode>(
          [...changes].map((change) =>
            change.type === "position" ? { ...change, id: now(change.id) } : change,
          ),
        )
      : changes;

  const stop = (dragged: AppNode[]) => {
    const from = before.current;
    if (!from) return;
    const ids = dragged.map((node) => now(node.id));
    // One copy alone keeps its settings closed, like a new component.
    if (copies.current && ids.length === 1) store.setState({ placed: ids[0] });
    before.current = null;
    copies.current = null;
    setCopying(false);
    store.setState({ nodes: intoGroups(store.getState().nodes, new Set(ids)) });

    store.temporal.getState().resume();
    const where = (all: AppNode[]) =>
      JSON.stringify(all.map((n) => [n.id, n.position, n.parentId]));
    if (where(from.nodes) === where(store.getState().nodes)) return;
    store.temporal.setState((state) => ({
      pastStates: [...state.pastStates, from].slice(-HISTORY_LIMIT),
      futureStates: [],
    }));
  };

  return { copying, start, move, stop, redirect };
}
