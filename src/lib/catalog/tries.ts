import type { LoadProfile } from "@/lib/simulation/load-profile";
import type { Outage } from "@/lib/simulation/run-settings";
import { isNote, isPart } from "@/lib/topology/kinds";
import type { AppNode, TopologyNoteData } from "@/lib/topology/types";
import { NO_TRIES, templates, type Template, type TemplateConfig } from "./templates";

export { NO_TRIES };

// Something worth trying in a template: a question, and a button that finds
// out. The run gives the answer, because the design can have changed.
export interface Try {
  asks: string;
  does: string;
  // Steady when it isn't about the traffic.
  load?: LoadProfile;
  // Components go by their id in the template.
  down?: string;
  set?: Record<string, TemplateConfig>;
  // Runs both designs of the template at once.
  both?: boolean;
  // The second that has the answer, when it takes longer than usual.
  answer?: number;
}

export interface NextTry {
  note: string;
  index: number;
  item: Try;
  tried: number[];
  down: string | null;
  set: Map<string, TemplateConfig>;
}

// The component a template talks about, as long as there is no doubt which.
function findPart(nodes: AppNode[], template: Template, id: string) {
  const { componentId, label } = template.components.find((item) => item.id === id)!;
  const same = nodes.filter(isPart).filter(({ data }) => data.componentId === componentId);
  const named = same.filter(({ data }) => data.label === label);
  const [found] = named.length === 1 ? named : same.length === 1 ? same : [];
  return found?.id;
}

// Notes from before templates left a mark still have the template's title.
const templateOf = ({ tries, text }: TopologyNoteData) =>
  templates.find(({ id, note }) =>
    tries ? id === tries : text.split("\n", 1)[0] === note.split("\n", 1)[0],
  );

// A copy beside the original explains the same, but doesn't suggest it all again.
export function withoutTries(node: AppNode): AppNode {
  if (!isNote(node) || !templateOf(node.data)) return node;
  const { tried: _, ...data } = node.data;
  return { ...node, data: { ...data, tries: NO_TRIES } };
}

// The first one left, of a design that began as a template. What can't be done
// any more is skipped.
export function nextTry(nodes: AppNode[], skip: ReadonlySet<string> = new Set()): NextTry | null {
  for (const node of nodes) {
    if (!isNote(node) || skip.has(node.id)) continue;
    const data = node.data as TopologyNoteData;
    const { tried = [] } = data;
    const template = templateOf(data);
    if (!template) continue;
    for (const [index, item] of template.tries.entries()) {
      if (tried.includes(index) || skip.has(`${node.id} ${index}`)) continue;
      const down = item.down ? findPart(nodes, template, item.down) : null;
      const set = Object.entries(item.set ?? {}).map(
        ([id, config]) => [findPart(nodes, template, id), config] as const,
      );
      if (down === undefined || set.some(([id]) => !id)) continue;
      return { note: node.id, index, item, tried, down, set: new Map(set as [string, TemplateConfig][]) };
    }
  }
  return null;
}

export interface Playing {
  load: LoadProfile;
  outages: Outage[];
  second: number;
  both: boolean;
}

// Long enough to have seen what it does.
const SEEN_S = 8;

// Whether it is being done, by its button or by hand, and has been seen.
export function progressOf({ item, down, set }: NextTry, nodes: AppNode[], { load, outages, second, both }: Playing) {
  const outage = outages.find(({ id, copies, slow }) => id === down && !copies && !slow);
  const isSet = [...set].every(([id, config]) => {
    const data = nodes.find((node) => node.id === id)?.data as TemplateConfig | undefined;
    return Object.entries(config).every(([key, value]) => data?.[key as keyof TemplateConfig] === value);
  });
  const doing = isSet && (!item.both || both) && (!item.load || load.kind === item.load.kind) && (!down || !!outage);
  if (!doing) return "waiting" as const;
  const from = Math.max(outage?.from ?? 0, item.load && load.kind !== "constant" ? load.startS : 0);
  return second >= (item.answer ?? from + SEEN_S) ? ("seen" as const) : ("doing" as const);
}
