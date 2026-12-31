import type { Edge, Node } from "@xyflow/react";
import type {
  EdgeStyle,
  TopologyEdgeData,
  TopologyGroupData,
  TopologyNodeData,
  TopologyNoteData,
} from "@/lib/topology/types";
import { componentCatalog } from "./components";
import { NOTE_COLOR } from "./colors";
import type { Try } from "./tries";
import { NOTE_GAP, PAD, STEP, TITLE } from "@/lib/topology/grid";
import { CARD, CLIENT, isTraffic } from "@/lib/topology/kinds";

export type TemplateConfig = Partial<
  Pick<
    TopologyNodeData,
    | "capacity"
    | "instances"
    | "buffer"
    | "hitRatio"
    | "fanout"
    | "latencyMs"
    | "failRate"
    | "rps"
    | "timeoutMs"
    | "atOnce"
    | "rateLimit"
    | "rateBurst"
    | "maxInstances"
    | "targetBusy"
    | "startupS"
    | "quietS"
    | "takesOver"
    | "noticeS"
    | "returnS"
    | "passesOn"
    | "items"
    | "reading"
    | "partitions"
  >
>;

export type TemplateEdgeConfig = Partial<
  Pick<
    TopologyEdgeData,
    | "label"
    | "share"
    | "retries"
    | "retryLimit"
    | "backoffMs"
    | "timeoutMs"
    | "breakerThreshold"
    | "breakerCooldownMs"
  >
>;

export interface TemplateGroup {
  id: string;
  label: string;
  color: string;
}

export interface TemplateComponent {
  id: string;
  componentId: string;
  label?: string;
  // Column and row. Half rows are fine.
  at: [column: number, row: number];
  group?: string;
  config?: TemplateConfig;
}

export interface TemplateEdge extends TemplateEdgeConfig {
  from: string;
  to: string;
  style?: EdgeStyle;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  concepts: string[];
  groups: TemplateGroup[];
  note: string;
  tries: Try[];
  components: TemplateComponent[];
  edges: TemplateEdge[];
  // The same system done differently, below it. A run tests one of them or both.
  beside?: Pick<Template, "note" | "components" | "edges">;
}

export type TemplateIds = (kind: "node" | "group" | "note") => number;

export interface BuiltTemplate {
  nodes: (
    | Node<TopologyGroupData>
    | Node<TopologyNodeData>
    | Node<TopologyNoteData>
  )[];
  edges: Edge<TopologyEdgeData>[];
}

// Nothing more to suggest here. No template has this id.
export const NO_TRIES = "none";

const NOTE = { width: 440, height: 124 };
// Beside its cards, so that two designs are close enough to compare.
const SIDE_NOTE = { width: 304, height: 124 };

// Traffic cards are narrower, so they move over to keep the gaps equal.
function placeOf({ componentId, at: [column, row] }: TemplateComponent) {
  const { width } = isTraffic(componentId) ? CLIENT : CARD;
  return { x: column * STEP.x + CARD.width - width, y: row * STEP.y };
}

// Only as large as what is in it.
function around(items: TemplateComponent[]) {
  const places = items.map(placeOf);
  const x = Math.min(...places.map((place) => place.x)) - PAD;
  const y = Math.min(...places.map((place) => place.y)) - TITLE;
  return {
    x,
    y,
    width: Math.max(...places.map((place) => place.x)) + CARD.width + PAD - x,
    height: Math.max(...places.map((place) => place.y)) + CARD.height + PAD - y,
  };
}

// Templates use places on the canvas, React Flow the ones inside a group.
// Groups come first, because it needs parents before their children.
export function buildTemplate(
  template: Template,
  nextId: TemplateIds,
  origin: { x: number; y: number },
): BuiltTemplate {
  const ids = new Map<string, string>();
  const designs = template.beside ? [template, template.beside] : [template];
  const components = designs.flatMap((design) => design.components);
  // Which design a client or a note is of, only where there are two.
  const markOf = (index: number) => (designs.length > 1 ? { design: index + 1 } : {});
  const boxes = new Map(
    template.groups.map(({ id }) => [
      id,
      around(components.filter((item) => item.group === id)),
    ]),
  );

  const groupNodes = template.groups.map((group): Node<TopologyGroupData> => {
    const id = `group-${nextId("group")}`;
    ids.set(group.id, id);
    const { x, y, width, height } = boxes.get(group.id)!;
    return {
      id,
      type: "group-container",
      position: { x: origin.x + x, y: origin.y + y },
      style: { width, height },
      data: { label: group.label, color: group.color },
      zIndex: -1,
    };
  });

  const componentNodes = components.map(
    (item): Node<TopologyNodeData> => {
      const component = componentCatalog.find((c) => c.id === item.componentId);
      if (!component) {
        throw new Error(`Unknown component id: ${item.componentId}`);
      }

      const id = `${component.id}-${nextId("node")}`;
      ids.set(item.id, id);

      const box = item.group ? boxes.get(item.group) : undefined;
      const { x, y } = placeOf(item);
      const parentId = item.group ? ids.get(item.group) : undefined;
      if (item.group && (!box || !parentId)) {
        throw new Error(`Unknown template group: ${item.group}`);
      }

      const node: Node<TopologyNodeData> = {
        id,
        type: "component",
        position: box
          ? { x: x - box.x, y: y - box.y }
          : { x: origin.x + x, y: origin.y + y },
        data: {
          componentId: component.id,
          label: item.label ?? component.label,
          category: component.category,
          ...item.config,
          ...(component.category === "client" && markOf(designs.findIndex((design) => design.components.includes(item)))),
        },
      };
      if (parentId) node.parentId = parentId;
      return node;
    },
  );

  const notes = designs.map((design, index): Node<TopologyNoteData> => {
    const all = around(design.components);
    const size = template.beside ? SIDE_NOTE : NOTE;
    const at = template.beside
      ? { x: all.x + all.width - PAD + NOTE_GAP, y: all.y + TITLE + (CARD.height - size.height) / 2 }
      : { x: all.x + PAD, y: all.y + all.height + NOTE_GAP };
    return {
      id: `note-${nextId("note")}`,
      type: "note",
      position: { x: origin.x + at.x, y: origin.y + at.y },
      style: { ...size },
      data: { text: design.note, color: NOTE_COLOR, tries: index ? NO_TRIES : template.id, ...markOf(index) },
    };
  });

  const edges = designs.flatMap((design) => design.edges).map(
    ({ from, to, style, ...config }): Edge<TopologyEdgeData> => {
      const source = ids.get(from);
      const target = ids.get(to);
      if (!source || !target) {
        throw new Error(`Unknown template edge: ${from} -> ${to}`);
      }
      return {
        id: `edge-${source}-${target}`,
        source,
        target,
        type: "component",
        data: { style: style ?? "sync", direction: "forward", ...config },
      };
    },
  );

  return { nodes: [...groupNodes, ...componentNodes, ...notes], edges };
}

export { templates } from "./template-list";
