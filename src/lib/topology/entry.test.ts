import { expect, it } from "vitest";
import { entryOf } from "./entry";
import type { AppEdge, AppNode, NodeCategory } from "./types";

const part = (id: string, category: NodeCategory, x: number): AppNode => ({
  id,
  type: "component",
  position: { x, y: 0 },
  data: { componentId: id, label: id, category },
});
const link = (source: string, target: string) => ({ id: `${source}-${target}`, source, target }) as AppEdge;
const nodes = [part("client", "client", -200), part("db", "database", 0), part("api", "compute", 100), part("queue", "messaging", 200)];

it("lets traffic in at the first component that nothing calls", () => {
  expect(entryOf(nodes, [])?.id).toBe("db");
  expect(entryOf(nodes, [link("api", "db")])?.id).toBe("api");
});

it("takes the leftmost one when they all call each other", () => {
  expect(entryOf(nodes, [link("api", "db"), link("db", "queue"), link("queue", "api")])?.id).toBe("db");
});

it("has nowhere to go without components", () => {
  expect(entryOf(nodes.slice(0, 1), [])).toBeNull();
  expect(entryOf([], [])).toBeNull();
});
