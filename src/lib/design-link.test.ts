import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildTemplate, templates } from "./catalog/templates";
import { packDesign, unpackDesign, type LinkedDesign } from "./design-link";
import { fromTopology } from "./simulation/from-topology";
import { STEADY } from "./simulation/load-profile";
import { resolveGraph } from "./simulation/presets";
import { recordRun } from "./simulation/recording";
import { validateTopology } from "./topology/io";

const steady = { profile: STEADY, outages: [] };
const example = (id: string): LinkedDesign => {
  const template = templates.find((item) => item.id === id)!;
  let n = 0;
  // Ids as long as the ones the app gives.
  const built = buildTemplate(template, () => ++n, { x: 0, y: 0 });
  const long = (value: string) => `${value}-${"0123456789abcdef".repeat(2)}`;
  return {
    name: template.name,
    run: steady,
    ...validateTopology({
      nodes: built.nodes.map((node) => ({ ...node, id: long(node.id), ...(node.parentId && { parentId: long(node.parentId) }) })),
      edges: built.edges.map((edge) => ({ ...edge, id: long(edge.id), source: long(edge.source), target: long(edge.target) })),
    }),
  };
};
const packedRaw = (value: unknown) => `1${deflateRawSync(JSON.stringify(value)).toString("base64url")}`;

// Everything but the ids, which are new.
const contentOf = ({ nodes, edges }: LinkedDesign) => {
  const at = new Map(nodes.map(({ id }, i) => [id, i]));
  return {
    nodes: nodes.map(({ id, parentId, position, ...rest }) => ({
      ...rest,
      parent: at.get(parentId ?? ""),
      position: { x: Math.round(position.x), y: Math.round(position.y) },
    })),
    edges: edges.map(({ id, source, target, ...rest }) => ({ ...rest, source: at.get(source), target: at.get(target) })),
  };
};

describe("a design in a link", () => {
  it.each(templates.map(({ id }) => id))("comes back whole: %s", async (id) => {
    const design = example(id);
    const packed = await packDesign(design);
    const opened = (await unpackDesign(packed))!;
    expect(contentOf(opened)).toEqual(contentOf(design));
    expect(opened.name).toBe(design.name);
    // Fits in one chat message, with the address in front of it.
    expect(packed.length).toBeLessThan(1500);
    expect(packed).toMatch(/^[\w-]+$/);
  });

  it("gives the same run", async () => {
    const design = example("mpesa-checkout");
    const opened = (await unpackDesign(await packDesign(design)))!;
    const play = ({ nodes, edges }: LinkedDesign) => recordRun(resolveGraph(fromTopology(nodes, edges)), STEADY).summary!;
    const [before, after] = [play(design), play(opened)];
    expect([after.generated, after.succeeded, after.lost, after.latency?.p99]).toEqual([before.generated, before.succeeded, before.lost, before.latency?.p99]);
  });

  it("keeps the traffic and what is broken, on the same component", async () => {
    const design = example("url-shortener");
    const broken = design.nodes.findIndex(({ data }) => data.componentId === "postgresql");
    const run = {
      profile: { kind: "spike" as const, startS: 60, durationS: 30, factor: 4 },
      outages: [{ id: design.nodes[broken].id, from: 10, until: 40 }],
    };
    const opened = (await unpackDesign(await packDesign({ ...design, run })))!;
    expect(opened.run).toEqual({ ...run, outages: [{ id: opened.nodes[broken].id, from: 10, until: 40 }] });
  });

  it("keeps names and notes in any language", async () => {
    const design = example("resilient-api");
    const nodes = design.nodes.map((node) => (node.type === "note" ? { ...node, data: { ...node.data, text: "Habari 👋 日本語" } } : node));
    const opened = (await unpackDesign(await packDesign({ ...design, nodes, name: "Mfumo wa malipo é" })))!;
    expect(opened.name).toBe("Mfumo wa malipo é");
    expect(opened.nodes.find(({ type }) => type === "note")!.data.text).toBe("Habari 👋 日本語");
  });

  it("is refused when it was cut off, changed or is no design", async () => {
    const packed = await packDesign(example("chat-app"));
    for (const text of ["", "1", "#", "1%%%", `2${packed.slice(1)}`, packed.slice(0, -40), packed.slice(0, 300), packedRaw({ hello: 1 }), packedRaw(null), packedRaw([])]) {
      expect(await unpackDesign(text), text.slice(0, 20)).toBeNull();
    }
  });

  it("takes nothing from a link that a file couldn't bring", async () => {
    const part = { id: "a", type: "component", position: { x: 0, y: 0 }, data: { componentId: "redis", capacity: -5, evil: "<script>" }, onClick: "x" };
    const opened = (await unpackDesign(packedRaw({ name: "x".repeat(500), nodes: [part], edges: [], run: { outages: ["nobody"] } })))!;
    expect(opened.name).toBe("Untitled project");
    expect(opened.run.outages).toEqual([]);
    expect(JSON.stringify(opened)).not.toMatch(/evil|onClick|script/);
    expect(await unpackDesign(packedRaw({ nodes: [{ ...part, id: "constructor" }], edges: [] }))).toBeNull();
  });

  it("stops when a short link holds far too much", async () => {
    // A design that is fine, followed by nothing but spaces.
    const text = (spaces: number) => `{"nodes":[],"edges":[]}${" ".repeat(spaces)}`;
    const packed = (spaces: number) => `1${deflateRawSync(text(spaces)).toString("base64url")}`;
    expect(await unpackDesign(packed(1000))).not.toBeNull();
    expect(packed(50_000_000).length).toBeLessThan(100_000);
    expect(await unpackDesign(packed(50_000_000))).toBeNull();
  });
});
