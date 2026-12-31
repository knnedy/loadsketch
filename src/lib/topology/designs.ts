import { sends } from "./entry";
import { isArea, isNote, isPart, nameOf } from "./kinds";
import type { AppEdge, AppNode, TopologyNodeData } from "./types";

type Client = AppNode & { data: TopologyNodeData };

// One of several designs on a canvas.
export interface Design {
  mark: number;
  name: string;
  // Its components, and the groups and notes that belong to it.
  ids: Set<string>;
}

// The mark of the design to test. Without one it is the newest.
export type Testing = number | "all";

interface Group {
  marks: Set<number>;
  clients: Client[];
  ids: Set<string>;
}

// Nobody put it beside something else.
const UNMARKED = 0;
const markOf = ({ data }: AppNode) => (data as { design?: number }).design ?? UNMARKED;

function marked(node: AppNode, mark: number): AppNode {
  if (markOf(node) === mark) return node;
  const { design: _, ...data } = node.data as TopologyNodeData;
  return { ...node, data: mark === UNMARKED ? data : { ...data, design: mark } };
}

// Everything that is linked together and gets traffic. What came together stays
// together, even in two pieces, so the mark is on the clients: a component
// that is linked to another design later goes with that one.
function groupsIn(nodes: AppNode[], edges: AppEdge[]): Group[] {
  const parts = new Map(nodes.filter(isPart).map((node) => [node.id, node]));
  const links = edges.filter(({ source, target }) => parts.has(source) && parts.has(target));
  const beside = new Map([...parts.keys()].map((id) => [id, [] as string[]]));
  const sending = new Set<string>();
  for (const { source, target, data } of links) {
    beside.get(source)!.push(target);
    beside.get(target)!.push(source);
    if (data?.share !== 0) sending.add(source);
  }
  const seen = new Set<string>();
  let groups: Group[] = [];
  for (const start of parts.keys()) {
    if (seen.has(start)) continue;
    const ids = new Set([start]);
    // A set goes on to what is added while going through it.
    for (const id of ids) for (const next of beside.get(id)!) ids.add(next);
    for (const id of ids) seen.add(id);
    const clients = [...ids].map((id) => parts.get(id)!).filter((node) => sends(node) && sending.has(node.id));
    if (!clients.length) continue;
    const own = clients.map(markOf).filter((mark) => mark !== UNMARKED);
    const marks = new Set(own.length ? own : [UNMARKED]);
    const same = groups.filter((group) => [...marks].some((mark) => group.marks.has(mark)));
    const all = [...same, { marks, clients, ids }];
    groups = [
      ...groups.filter((group) => !same.includes(group)),
      {
        marks: new Set(all.flatMap((group) => [...group.marks])),
        clients: all.flatMap((group) => group.clients),
        ids: new Set(all.flatMap((group) => [...group.ids])),
      },
    ];
  }
  return groups.toSorted((a, b) => newest(a) - newest(b));
}

const newest = ({ marks }: Group) => Math.max(...marks);

function nameFor({ clients, ids }: Group, notes: AppNode[], nodes: AppNode[], edges: AppEdge[]) {
  const titled = notes.find((node) => isNote(node) && node.data.text.startsWith("# "));
  if (titled) return nameOf(titled);
  const [client] = clients;
  const first = edges.find(({ source, target }) => source === client.id && ids.has(target))!;
  return `${client.data.label} → ${nameOf(nodes.find(({ id }) => id === first.target)!)}`;
}

// The designs on a canvas, oldest first. None when it is all one design, which it
// is until something with traffic of its own is put beside it.
export function designsIn(nodes: AppNode[], edges: AppEdge[]): Design[] {
  const groups = groupsIn(nodes, edges);
  if (groups.length < 2) return [];
  const used = new Map<string, number>();
  return groups.map((group) => {
    const notes = nodes.filter((node) => isNote(node) && markOf(node) !== UNMARKED && group.marks.has(markOf(node)));
    const areas = nodes.filter((node) => {
      const inside = isArea(node) ? nodes.filter((item) => item.parentId === node.id && isPart(item)) : [];
      return inside.length > 0 && inside.every(({ id }) => group.ids.has(id));
    });
    const name = nameFor(group, notes, nodes, edges);
    const count = (used.get(name) ?? 0) + 1;
    used.set(name, count);
    return {
      mark: newest(group),
      name: count > 1 ? `${name} (${count})` : name,
      ids: new Set([...group.ids, ...[...notes, ...areas].map(({ id }) => id)]),
    };
  });
}

// Null when all of them are tested together, or there is only one.
export const designTested = (designs: Design[], testing?: Testing): Design | null =>
  testing === "all" ? null : (designs.find(({ mark }) => mark === testing) ?? designs.at(-1) ?? null);

// Someone who opens a template with two of them starts with the first.
export function startWith(nodes: AppNode[], edges: AppEdge[]): { design?: number } {
  const [first] = designsIn(nodes, edges);
  return first ? { design: first.mark } : {};
}

// What a run leaves alone.
export const idsAside = (designs: Design[], tested: Design | null): Set<string> =>
  new Set(tested ? designs.filter((design) => design !== tested).flatMap(({ ids }) => [...ids]) : []);

interface Part {
  nodes: AppNode[];
  edges: AppEdge[];
}

// Gives its designs the marks from `first` on.
function numbered({ nodes, edges }: Part, first: number): { nodes: AppNode[]; count: number } {
  const groups = groupsIn(nodes, edges);
  const marks = new Map(groups.flatMap((group, i) => group.clients.map(({ id }) => [id, first + i] as const)));
  const ofNote = (node: AppNode) => {
    // With one design there is no doubt what a note is about.
    if (groups.length === 1) return first;
    const at = markOf(node) === UNMARKED ? -1 : groups.findIndex((group) => group.marks.has(markOf(node)));
    return at < 0 ? UNMARKED : first + at;
  };
  return {
    count: groups.length,
    nodes: nodes.map((node) => {
      if (isNote(node)) return marked(node, ofNote(node));
      return isPart(node) ? marked(node, marks.get(node.id) ?? UNMARKED) : node;
    }),
  };
}

// Marks what is put beside a design as one of its own, when it brings its own
// traffic. Anything else becomes part of whatever it is linked to.
export function apart(there: Part, coming: Part): { there: AppNode[]; coming: AppNode[] } {
  if (!there.nodes.some(isPart)) return { there: there.nodes, coming: coming.nodes };
  const old = numbered(there, 1);
  const added = numbered(coming, old.count + 1);
  return { there: added.count ? old.nodes : there.nodes, coming: added.nodes };
}
