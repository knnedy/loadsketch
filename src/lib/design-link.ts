import { componentCatalog } from "./catalog/components";
import type { Work } from "./draft";
import { sanitizeRunSettings } from "./simulation/run-settings";
import { validateTopology } from "./topology/io";
import { isPart } from "./topology/kinds";
import { MAX_SAVE_BYTES } from "./topology/limits";
import type { AppEdge, AppNode } from "./topology/types";
import { normalizeProjectName } from "./utils";

// A design packed into the part of a link after the "#", which browsers never
// send to a server. The first character says how it was packed.
const PACKING = "1";
const UNNAMED = "Untitled project";

export type LinkedDesign = Work & { name: string };

const names = new Map(componentCatalog.map(({ id, label }) => [id, label]));

// Only what `validateTopology` can't work out again.
function slimNode({ type, position, style, width, height, data }: AppNode, id: string, parentId?: string) {
  const at = { id, type, position: { x: Math.round(position.x), y: Math.round(position.y) }, parentId };
  if (!isPart({ type, data } as AppNode)) return { ...at, style, width, height, data };
  const { category, label, ...rest } = data as { category?: unknown; label?: unknown; componentId: string };
  return { ...at, data: { ...rest, ...(label !== names.get(rest.componentId) && { label }) } };
}

function slimEdge({ sourceHandle, targetHandle, data }: AppEdge, id: string, source: string, target: string) {
  const { style, direction, ...rest } = data ?? {};
  return {
    id,
    source,
    target,
    sourceHandle: sourceHandle ?? undefined,
    targetHandle: targetHandle ?? undefined,
    data: { ...rest, ...(style === "async" && { style }), ...(direction !== "forward" && { direction }) },
  };
}

async function through(bytes: Uint8Array<ArrayBuffer>, change: GenericTransformStream, most = Infinity) {
  const reader = (new Blob([bytes]).stream().pipeThrough(change) as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    length += next.value.length;
    // A short link can unpack into gigabytes, so stop at what a design can be.
    if (length > most) {
      await reader.cancel();
      throw new Error("Too large");
    }
    parts.push(next.value);
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

function toText(bytes: Uint8Array) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

export async function packDesign({ name, nodes, edges, run }: LinkedDesign): Promise<string> {
  // Ids are long and random, which is most of what a link would be.
  const ids = new Map(nodes.map((node, i) => [node.id, `n${i}`]));
  const text = JSON.stringify({
    name,
    nodes: nodes.map((node) => slimNode(node, ids.get(node.id)!, ids.get(node.parentId ?? ""))),
    edges: edges.map((edge, i) => slimEdge(edge, `e${i}`, ids.get(edge.source)!, ids.get(edge.target)!)),
    run: { ...run, outages: run.outages.flatMap((out) => (ids.has(out.id) ? [{ ...out, id: ids.get(out.id)! }] : [])) },
  });
  return PACKING + toText(await through(new TextEncoder().encode(text), new CompressionStream("deflate-raw")));
}

// Anyone can write a link, so what is in it is checked like a file. Null when it
// was cut off, damaged or made by something else.
export async function unpackDesign(packed: string): Promise<LinkedDesign | null> {
  if (!packed.startsWith(PACKING) || packed.length > MAX_SAVE_BYTES) return null;
  try {
    const bytes = await through(toBytes(packed.slice(1)), new DecompressionStream("deflate-raw"), MAX_SAVE_BYTES);
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const topology = validateTopology({ nodes: raw.nodes, edges: raw.edges });
    return {
      ...topology,
      name: normalizeProjectName(raw.name) ?? UNNAMED,
      run: sanitizeRunSettings(raw.run, new Set(topology.nodes.map(({ id }) => id))),
    };
  } catch {
    return null;
  }
}
