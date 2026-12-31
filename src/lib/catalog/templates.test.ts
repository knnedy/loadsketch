import { describe, expect, it } from "vitest";
import { fromTopology } from "@/lib/simulation/from-topology";
import { orderGraph } from "@/lib/simulation/graph";
import { resolveGraph } from "@/lib/simulation/presets";
import { createState, step } from "@/lib/simulation/step";
import type { Frame } from "@/lib/simulation/types";
import {
  buildTemplate,
  templates,
  type Template,
  type TemplateConfig,
} from "./templates";

const ORIGIN = { x: 0, y: 0 };

function counter() {
  let next = 0;
  return () => ++next;
}

function template(id: string): Template {
  const found = templates.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown template: ${id}`);
  return found;
}

function withConfig(
  source: Template,
  componentId: string,
  config: TemplateConfig,
): Template {
  return {
    ...source,
    components: source.components.map((item) =>
      item.componentId === componentId
        ? { ...item, config: { ...item.config, ...config } }
        : item,
    ),
  };
}

function simulate(
  source: Template,
  ticks: number,
  options: { load?: number; down?: string[] } = {},
) {
  const built = buildTemplate(source, counter(), ORIGIN);
  const graph = resolveGraph(fromTopology(built.nodes, built.edges));
  const ordered = orderGraph(graph);
  if (!ordered.ok) throw new Error(ordered.error);

  const idOf = (componentId: string) => {
    const node = built.nodes.find(
      (item) => item.data.componentId === componentId,
    );
    if (!node) throw new Error(`No ${componentId} in ${source.id}`);
    return node.id;
  };

  const faults = new Set((options.down ?? []).map(idOf));
  let state = createState();
  const frames: Frame[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = step(graph, ordered.order, state, options.load ?? 1, faults);
    state = result.state;
    frames.push(result.frame);
  }

  return { frames, last: frames[frames.length - 1], idOf };
}

const peak = (frames: Frame[], pick: (frame: Frame) => number) =>
  Math.max(...frames.map(pick));

describe.each(templates)("$name", (item) => {
  it("builds a runnable graph", () => {
    const built = buildTemplate(item, counter(), ORIGIN);
    const graph = resolveGraph(fromTopology(built.nodes, built.edges));

    expect(orderGraph(graph).ok).toBe(true);
    expect(graph.nodes).toHaveLength(item.components.length + (item.beside?.components.length ?? 0));
    expect(graph.edges).toHaveLength(item.edges.length + (item.beside?.edges.length ?? 0));
  });

  it("gives every node a unique id and lists groups before their children", () => {
    const built = buildTemplate(item, counter(), ORIGIN);
    const ids = built.nodes.map((node) => node.id);

    expect(new Set(ids).size).toBe(ids.length);
    built.nodes.forEach((node, index) => {
      if (!node.parentId) return;
      expect(ids.indexOf(node.parentId)).toBeGreaterThanOrEqual(0);
      expect(ids.indexOf(node.parentId)).toBeLessThan(index);
    });
  });
});

describe("three-tier web app", () => {
  const source = template("three-tier-web-app");

  it("serves steady load with nothing dropped and PostgreSQL about half used", () => {
    const { last, idOf } = simulate(source, 100);

    expect(last.totals.goodput).toBeCloseTo(2000, 6);
    expect(last.totals.dropped).toBeCloseTo(0, 6);
    expect(last.nodes[idOf("postgresql")].utilization).toBeCloseTo(
      160 / 300,
      6,
    );
  });

  it("buffers a 3× spike at first, then PostgreSQL drops while the API tier has headroom", () => {
    const { frames, last, idOf } = simulate(source, 200, { load: 3 });

    expect(frames[19].totals.dropped).toBeCloseTo(0, 6);
    expect(last.nodes[idOf("postgresql")].dropped).toBeGreaterThan(0);
    expect(last.nodes[idOf("api-server")].utilization).toBeCloseTo(0.8, 6);
    expect(last.totals.goodput).toBeLessThan(last.totals.generated);
  });
});

describe("order pipeline", () => {
  const source = template("order-pipeline");

  it("serves steady load with nothing dropped or lost", () => {
    const { last } = simulate(source, 100);

    expect(last.totals.goodput).toBeCloseTo(60, 6);
    expect(last.totals.dropped).toBeCloseTo(0, 6);
    expect(last.totals.lost).toBeCloseTo(0, 6);
  });

  it("keeps the orders waiting with the worker killed", () => {
    const { last, idOf } = simulate(source, 50, { down: ["background-worker"] });

    expect(last.totals.goodput).toBeCloseTo(60, 6);
    expect(last.totals.lost).toBeCloseTo(0, 6);
    expect(last.nodes[idOf("sqs")].queue).toBeCloseTo(300, 6);
  });

  it("retries, then short-circuits, with Stripe killed", () => {
    const { frames, last } = simulate(source, 100, { down: ["stripe"] });

    expect(peak(frames, (f) => f.totals.retries)).toBeGreaterThan(0);
    expect(peak(frames, (f) => f.totals.shortCircuited)).toBeGreaterThan(0);
    expect(last.totals.goodput).toBeCloseTo(60, 6);
  });

  it("sheds a 3× spike at the gateway and builds a queue backlog", () => {
    const { last, idOf } = simulate(source, 200, { load: 3 });

    expect(last.totals.throttled).toBeGreaterThan(50);
    expect(last.nodes[idOf("sqs")].queue).toBeGreaterThan(700);
    expect(last.totals.goodput).toBeLessThan(last.totals.generated);
  });
});

describe("resilient API under failure", () => {
  const source = template("resilient-api");

  it("runs healthy at the default error rate", () => {
    const { frames, last } = simulate(source, 100);

    expect(last.totals.goodput).toBeCloseTo(100, 2);
    expect(peak(frames, (f) => f.totals.shortCircuited)).toBeCloseTo(0, 6);
    expect(peak(frames, (f) => f.totals.timedOut)).toBeCloseTo(0, 6);
  });

  it("forms a retry storm at an 80% error rate, then the breaker opens", () => {
    const baseline = simulate(source, 100);
    const storm = simulate(
      withConfig(source, "twilio", { failRate: 0.8 }),
      100,
    );
    const retries = (f: Frame) => f.totals.retries;

    expect(peak(storm.frames, retries)).toBeGreaterThan(30);
    expect(peak(storm.frames, retries)).toBeGreaterThan(
      peak(baseline.frames, retries) * 10,
    );
    expect(peak(storm.frames, (f) => f.totals.shortCircuited)).toBeGreaterThan(
      0,
    );
  });

  it("times out requests waiting in PostgreSQL's line during a 3× spike", () => {
    const { frames } = simulate(source, 150, { load: 3 });

    expect(peak(frames, (f) => f.totals.timedOut)).toBeGreaterThan(0);
  });
});
