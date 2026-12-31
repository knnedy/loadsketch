import { onItsOwn, partOf } from "@/lib/topology/copy";
import { parseTopology, serializeTopology } from "@/lib/topology/io";
import { MAX_EDGES, MAX_NODES, MAX_PASTE_LENGTH } from "@/lib/topology/limits";
import { boundsOf, boxOf, contains, freeSpot, isGroup, type Point } from "@/lib/topology/placement";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import type { TopologyStore } from "./store/topology-store";

const NOT_OURS = "What you copied isn't from a design. Select something here and copy it first.";
const TOO_MANY = `That is too much for one design. It can have up to ${MAX_NODES} components, notes and groups, and ${MAX_EDGES.toLocaleString("en")} links.`;

// For when the browser doesn't let a page read what was copied.
let kept: string | null = null;

function read(text: string) {
  const json = text.trim();
  if (!json.startsWith("{") || json.length > MAX_PASTE_LENGTH) throw new Error(NOT_OURS);
  const part = parseTopology(json);
  if (!part.nodes.length) throw new Error(NOT_OURS);
  return part;
}

// Around a point, below what is there already. Over a group it goes inside.
function spotFor(part: AppNode[], { x, y }: Point, nodes: AppNode[]): Point {
  const size = boundsOf(part.filter((node) => !node.parentId).map((node) => boxOf(node, part)));
  const from = { x: Math.round(x - size.width / 2), y: Math.round(y - size.height / 2) };
  const boxes = (of: AppNode[]) => of.map((node) => boxOf(node, nodes));
  const group = !part.some(isGroup) && nodes.find((node) => isGroup(node) && contains(boxOf(node, nodes), { x, y }));
  if (group) {
    const spot = freeSpot(from, size, boxes(nodes.filter((node) => node.parentId === group.id)));
    const middle = { x: spot.x + size.width / 2, y: spot.y + size.height / 2 };
    if (contains(boxOf(group, nodes), middle)) return spot;
  }
  return freeSpot(from, size, boxes(nodes.filter((node) => !node.parentId)));
}

// `show` selects what is new and brings it into view.
export function createClipboard(
  store: TopologyStore,
  { middle, show, start }: {
    middle: () => Point;
    show: (ids: string[]) => void;
    start: (nodes: AppNode[], edges: AppEdge[]) => void;
  },
) {
  const topology = store.getState;
  const chosen = () => topology().nodes.filter((node) => node.selected);

  // `into` comes with the keys. A menu has to ask the browser instead.
  const copy = (into?: DataTransfer | null) => {
    const { nodes, edges } = topology();
    const part = partOf(nodes, edges, chosen().map((node) => node.id));
    if (!part.nodes.length) return false;
    const alone = onItsOwn(part, nodes);
    const text = serializeTopology(alone.nodes, alone.edges);
    kept = text;
    if (into) into.setData("text/plain", text);
    else void navigator.clipboard?.writeText(text).catch(() => {});
    return true;
  };

  const paste = (text: string, at: Point = middle()) => {
    const { nodes, edges, insertTopology, say } = topology();
    try {
      const part = read(text);
      if (nodes.length + part.nodes.length > MAX_NODES || edges.length + part.edges.length > MAX_EDGES) {
        throw new Error(TOO_MANY);
      }
      say(null);
      if (!nodes.length) return start(part.nodes, part.edges);
      show(insertTopology(part.nodes, part.edges, spotFor(part.nodes, at, nodes)));
    } catch (error) {
      say(error instanceof Error ? error.message : NOT_OURS);
    }
  };

  return {
    copy,
    cut: (into?: DataTransfer | null) => {
      if (!copy(into)) return false;
      const { nodes, edges, select, deleteSelection } = topology();
      // What is in a group was copied with it, so it goes with it.
      select(partOf(nodes, edges, chosen().map((node) => node.id)).nodes.map((node) => node.id));
      deleteSelection();
      return true;
    },
    paste,
    pasteFromMenu: async (at?: Point) => {
      const text = await navigator.clipboard?.readText().catch(() => null) ?? kept;
      if (text === null) topology().say("This browser only lets you paste with the keyboard.");
      else paste(text, at);
    },
  };
}
