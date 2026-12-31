import { expect, it } from "vitest";
import { componentCatalog } from "@/lib/catalog/components";
import { templates } from "@/lib/catalog/templates";
import { designsIn, designTested, idsAside, startWith } from "@/lib/topology/designs";
import { validateTopology } from "@/lib/topology/io";
import { isPart } from "@/lib/topology/kinds";
import { createTopologyStore } from "./topology-store";

const template = (id: string) => templates.find((item) => item.id === id)!;
const component = (id: string) => componentCatalog.find((item) => item.id === id)!;
const size = { width: 176, height: 104 };

function canvas(...ids: string[]) {
  const store = createTopologyStore();
  const get = store.getState;
  for (const id of ids) get().insertTemplate(template(id));
  const link = (source: string, target: string) => get().onConnect({ source, target, sourceHandle: null, targetHandle: null });
  return {
    store,
    get,
    link,
    names: () => designsIn(get().nodes, get().edges).map(({ name }) => name),
    find: (label: string) => get().nodes.filter(isPart).findLast(({ data }) => data.label === label)!.id,
  };
}

it("takes every template for one design, also in two pieces", () => {
  for (const { id, beside } of templates) if (!beside) expect(canvas(id).names()).toEqual([]);
});

it("knows the two designs of a template, also beside another one", () => {
  const two = ["No limit on retries", "At most 10% retries"];
  const { get, names } = canvas("retry-storm");
  expect(names()).toEqual(two);
  const [first, second] = designsIn(get().nodes, get().edges);
  expect(first.ids.size + second.ids.size).toBe(get().nodes.length);
  expect(startWith(get().nodes, get().edges)).toEqual({ design: first.mark });
  expect(canvas("saas-starter", "retry-storm").names()).toEqual(["SaaS starter", ...two]);
  const one = canvas("saas-starter").get();
  expect(startWith(one.nodes, one.edges)).toEqual({});
});

it("keeps templates apart, and the pieces of one together", () => {
  const { get, names } = canvas("mpesa-checkout", "saas-starter");
  expect(names()).toEqual(["M-Pesa checkout", "SaaS starter"]);
  const designs = designsIn(get().nodes, get().edges);
  expect(designs.flatMap(({ ids }) => [...ids])).toHaveLength(get().nodes.length);
});

it("tests the newest until another one is chosen", () => {
  const { get } = canvas("saas-starter", "chat-app", "url-shortener");
  const designs = designsIn(get().nodes, get().edges);
  expect(designTested(designs)?.name).toBe("URL shortener");
  expect(designTested(designs, designs[0].mark)?.name).toBe("SaaS starter");
  // One that is gone.
  expect(designTested(designs, 99)?.name).toBe("URL shortener");
  expect(designTested(designs, "all")).toBeNull();
  expect(idsAside(designs, designs[0]).size).toBe(designs[1].ids.size + designs[2].ids.size);
  expect(idsAside(designs, null).size).toBe(0);
});

it("makes them one design once they are linked, and two again without the link", () => {
  const { store, link, names, find } = canvas("saas-starter", "three-tier-web-app");
  link(find("Next.js"), find("Redis"));
  expect(names()).toEqual([]);
  store.temporal.getState().undo();
  expect(names()).toEqual(["SaaS starter", "Three-tier web app"]);
});

it("moves a component to the design it is linked to", () => {
  const { store, get, link, names, find } = canvas("three-tier-web-app", "saas-starter");
  const postgres = find("PostgreSQL");
  store.setState({ edges: get().edges.filter(({ target }) => target !== postgres) });
  link(find("Next.js"), postgres);
  expect(names()).toHaveLength(2);
  expect(designsIn(get().nodes, get().edges)[1].ids.has(postgres)).toBe(true);
});

it("takes what someone draws for one design", () => {
  const { get, link, names } = canvas();
  const add = (id: string) => get().addComponent(component(id), { size });
  for (let i = 0; i < 2; i++) link(add("client"), add("postgresql"));
  expect(names()).toEqual([]);
});

it("takes a copy with its own traffic for another design", () => {
  const { store, get, names } = canvas();
  const client = get().addComponent(component("client"), { size });
  const base = get().addComponent(component("postgresql"), { size, after: client });
  get().copyNodes([base], { x: 0, y: 300 });
  expect(names()).toEqual([]);
  get().copyNodes([client, base], { x: 0, y: 600 });
  expect(names()).toEqual(["Client → PostgreSQL", "Client → PostgreSQL (2)"]);
  store.temporal.getState().undo();
  expect(names()).toEqual([]);
});

it("replaces a design as one step to undo", () => {
  const { store, get, names } = canvas("saas-starter");
  const before = get().nodes;
  get().insertTemplate(template("chat-app"), true);
  expect(names()).toEqual([]);
  expect(get().nodes.some(({ id }) => before.some((node) => node.id === id))).toBe(false);
  store.temporal.getState().undo();
  expect(get().nodes).toBe(before);
});

it("still knows them after saving, and refuses marks that can't be", () => {
  const { get, names } = canvas("saas-starter", "chat-app");
  const saved = validateTopology(JSON.parse(JSON.stringify({ nodes: get().nodes, edges: get().edges })));
  expect(designsIn(saved.nodes, saved.edges).map(({ name }) => name)).toEqual(names());
  for (const design of [-1, 1.5, 1e9, "1", null]) {
    const nodes = get().nodes.map((node) => ({ ...node, data: { ...node.data, design } }));
    expect(JSON.stringify(validateTopology({ nodes, edges: get().edges }))).not.toContain('"design"');
  }
});
