import { markersForDirection } from "@/lib/topology/markers";
import { isNote } from "@/lib/topology/kinds";
import { buildProjectPreview } from "@/lib/topology/preview";
import type { AppEdge, AppNode, InitialTopology } from "@/lib/topology/types";
import { buildTemplate, templates } from "./templates";

// A template as a diagram of its own, without the note beside it.
export function exampleOf(id: string): InitialTopology {
  const template = templates.find((item) => item.id === id);
  if (!template) throw new Error(`Unknown template: ${id}`);
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const nodes = (built.nodes as AppNode[]).filter((node) => !isNote(node));
  const edges = built.edges.map((edge) => ({
    ...edge,
    ...markersForDirection("forward"),
  })) as AppEdge[];
  return { nodes, edges };
}

export function pictureOf(id: string) {
  const { nodes, edges } = exampleOf(id);
  return buildProjectPreview(nodes, edges, { named: true })!;
}
