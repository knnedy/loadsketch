import { markersForDirection } from "@/lib/topology/markers";
import { isNote } from "@/lib/topology/kinds";
import { buildProjectPreview } from "@/lib/topology/preview";
import type { AppEdge, AppNode, InitialTopology } from "@/lib/topology/types";
import { buildTemplate, templates } from "./templates";

// A template as a diagram to work on. Null for an id that isn't there, which
// can come from an address.
export function exampleWithNote(id: string): { name: string; topology: InitialTopology } | null {
  const template = templates.find((item) => item.id === id);
  if (!template) return null;
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const nodes = built.nodes as AppNode[];
  const edges = built.edges.map((edge) => ({
    ...edge,
    ...markersForDirection("forward"),
  })) as AppEdge[];
  return { name: template.name, topology: { nodes, edges } };
}

// The same without the note beside it, for a picture or a demo.
export function exampleOf(id: string): InitialTopology {
  const found = exampleWithNote(id);
  if (!found) throw new Error(`Unknown template: ${id}`);
  const { nodes, edges } = found.topology;
  return { nodes: nodes.filter((node) => !isNote(node)), edges };
}

export function pictureOf(id: string) {
  const { nodes, edges } = exampleOf(id);
  return buildProjectPreview(nodes, edges, { named: true })!;
}
