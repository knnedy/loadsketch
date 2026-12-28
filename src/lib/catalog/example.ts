import { isNote } from "@/lib/topology/kinds";
import { buildProjectPreview } from "@/lib/topology/preview";
import type { AppEdge, AppNode, InitialTopology } from "@/lib/topology/types";
import { CARD } from "@/lib/topology/kinds";
import { PAD, STEP } from "@/lib/topology/grid";
import { buildTemplate, templates, type Template } from "./templates";

export interface Example {
  name: string;
  topology: InitialTopology;
}

// A template as a diagram to work on. Null for an id that isn't there, which
// can come from an address.
export function exampleWithNote(id: string): Example | null {
  const template = templates.find((item) => item.id === id);
  return template ? build(template) : null;
}

function build(template: Template): Example {
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const nodes = built.nodes as AppNode[];
  const edges = built.edges as AppEdge[];
  return { name: template.name, topology: { nodes, edges } };
}

// The start of a SaaS and no more, close together, so a phone can show all of
// it with cards that can be read.
export function smallExample(): Example {
  const whole = templates.find(({ id }) => id === "saas-starter")!;
  const gap = 40;
  const column = (CARD.width + gap) / STEP.x;
  const places = new Map<string, [number, number]>([
    ["client", [0, 0.375]],
    ["app", [column, 0.375]],
    ["auth", [2 * column + PAD / STEP.x, 0]],
    ["db", [2 * column + PAD / STEP.x, 0.75]],
  ]);
  return build({
    ...whole,
    note: "# SaaS starter\n\nWhat most new products begin with. Payments and email come next.",
    components: whole.components.flatMap((item) => {
      const at = places.get(item.id);
      return at ? [{ ...item, at }] : [];
    }),
    edges: whole.edges.filter(({ to }) => places.has(to)),
  });
}

// The same without the note beside it, for a picture or a demo.
export function withoutNote({ topology: { nodes, edges } }: Example): InitialTopology {
  return { nodes: nodes.filter((node) => !isNote(node)), edges };
}

export function exampleOf(id: string): InitialTopology {
  const found = exampleWithNote(id);
  if (!found) throw new Error(`Unknown template: ${id}`);
  return withoutNote(found);
}

export function pictureOf(id: string) {
  const { nodes, edges } = exampleOf(id);
  return buildProjectPreview(nodes, edges, { named: true })!;
}
