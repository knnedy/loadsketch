import { isNote, nameOf } from "./kinds";
import type { AppEdge, AppNode } from "./types";

export interface Difference {
  // Names of what is in one design and not in the other. Notes are counted.
  added: string[];
  removed: string[];
  // Those in both, with another name or other settings.
  changed: string[];
  notes: number;
  linksAdded: number;
  linksRemoved: number;
  linksChanged: number;
  // Only where things are, or how large, is different.
  onlyMoved: boolean;
  same: boolean;
}

// Stored designs come back with their keys in another order.
function alike(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
    alike(left[key], right[key]),
  );
}

const sizeOf = (node: AppNode) => [
  node.width ?? node.style?.width,
  node.height ?? node.style?.height,
];

// Which design it came with is not something anybody set.
const settingsOf = ({ data }: AppNode) => ({ ...data, design: undefined });

const byId = <T extends { id: string }>(items: T[]) =>
  new Map(items.map((item) => [item.id, item]));

type Design = { nodes: AppNode[]; edges: AppEdge[] };

// What turns one design into the other.
export function compareDesigns(from: Design, to: Design): Difference {
  const [before, after] = [byId(from.nodes), byId(to.nodes)];
  const [linksBefore, linksAfter] = [byId(from.edges), byId(to.edges)];
  const added = to.nodes.filter((node) => !before.has(node.id));
  const removed = from.nodes.filter((node) => !after.has(node.id));
  const kept = to.nodes.filter((node) => before.has(node.id));
  const changed = kept.filter((node) => !alike(settingsOf(before.get(node.id)!), settingsOf(node)));
  const moved = kept.some((node) => {
    const old = before.get(node.id)!;
    return (
      !alike(old.position, node.position) ||
      !alike(sizeOf(old), sizeOf(node)) ||
      (old.parentId ?? null) !== (node.parentId ?? null)
    );
  });
  const names = (nodes: AppNode[]) => nodes.filter((node) => !isNote(node)).map(nameOf);
  const difference = {
    added: names(added),
    removed: names(removed),
    changed: names(changed),
    notes: [...added, ...removed, ...changed].filter(isNote).length,
    linksAdded: to.edges.filter((edge) => !linksBefore.has(edge.id)).length,
    linksRemoved: from.edges.filter((edge) => !linksAfter.has(edge.id)).length,
    linksChanged: to.edges.filter((edge) => {
      const old = linksBefore.get(edge.id);
      return (
        old &&
        !(old.source === edge.source && old.target === edge.target && alike(old.data, edge.data))
      );
    }).length,
  };
  const touched = Object.values(difference).some((value) =>
    typeof value === "number" ? value > 0 : value.length > 0,
  );
  return { ...difference, onlyMoved: moved && !touched, same: !moved && !touched };
}
