import { describe, expect, it } from "vitest";
import { findingsOf } from "@/lib/simulation/findings";
import { fromTopology } from "@/lib/simulation/from-topology";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import { resolveGraph } from "@/lib/simulation/presets";
import { findSize, recordRun } from "@/lib/simulation/recording";
import type { NodeFrame } from "@/lib/simulation/types";
import type { TopologyNodeData } from "@/lib/topology/types";
import type { AppNode } from "@/lib/topology/types";
import { buildTemplate, templates, type TemplateConfig } from "./templates";
import { nextTry, NO_TRIES, progressOf } from "./tries";

const STEADY: LoadProfile = { kind: "constant" };
const SPIKE: LoadProfile = { kind: "spike", startS: 60, durationS: 120, factor: 3 };

interface Options {
  down?: string;
  change?: Record<string, TemplateConfig>;
}

const done = new Map<string, ReturnType<typeof play>>();

// Each different run is played once and shared.
function run(...args: Parameters<typeof play>) {
  const key = JSON.stringify(args);
  if (!done.has(key)) done.set(key, play(...args));
  return done.get(key)!;
}

// Runs a template the way the app does. Components go by the name on the card.
function play(id: string, load: LoadProfile, { down, change = {} }: Options = {}) {
  const template = templates.find((item) => item.id === id)!;
  let next = 0;
  const built = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  const parts = built.nodes.filter((node) => node.type === "component");
  const names = new Map(
    parts.map((node) => [node.id, (node.data as TopologyNodeData).label]),
  );
  const idOf = (name: string) => {
    const found = [...names].find(([, label]) => label === name);
    if (!found) throw new Error(`No ${name} in ${id}`);
    return found[0];
  };
  for (const [name, config] of Object.entries(change)) {
    Object.assign(parts.find((node) => node.id === idOf(name))!.data, config);
  }
  const graph = resolveGraph(fromTopology(built.nodes, built.edges));
  const outages = down ? [{ id: idOf(down), from: 60, until: 120 }] : [];
  const result = recordRun(graph, load, outages);
  const at = (name: string, second: number): NodeFrame =>
    result.frames[second - 1].nodes[idOf(name)];
  const peak = (name: string, pick: (frame: NodeFrame) => number) =>
    Math.max(...result.frames.map((frame) => pick(frame.nodes[idOf(name)])));
  const answered = (second: number) => {
    const { goodput, generated } = result.frames[second - 1].totals;
    return goodput / generated;
  };
  const findings = findingsOf(result, names);
  const { problem } = findings;
  return {
    ...result,
    findings,
    at,
    peak,
    answered,
    breaks: problem && names.get(problem.id),
    cause: problem?.cause,
  };
}

const waiting = (frame: NodeFrame) => frame.queue;
const refused = (frame: NodeFrame) => frame.dropped;

describe("what the template notes promise", () => {
  it("has questions to try in each, and no tasks in the note", () => {
    for (const { note, tries } of templates) {
      expect(note).not.toContain("[ ]");
      expect(tries.length).toBeGreaterThan(1);
      for (const { asks, does } of tries) {
        expect(asks).toMatch(/^[A-Z].{15,52}\?$/);
        expect(does).toMatch(/^[A-Z].{8,28}$/);
      }
    }
  });

  // What breaks after each button is pressed, one after the other.
  it.each([
    ["three-tier-web-app", ["PostgreSQL", "API server 1", "PostgreSQL"]],
    ["saas-starter", ["Supabase", "Clerk"]],
    ["ai-assistant", ["Claude", null]],
    ["url-shortener", ["PostgreSQL", null]],
    ["chat-app", ["WebSocket server", "Kafka", null]],
    ["social-feed", ["Posts", null]],
    ["video-streaming", ["Catalog API", null]],
    ["mpesa-checkout", ["Callback API", "M-Pesa (Daraja)"]],
    ["order-pipeline", [null, null, "API gateway"]],
    ["ride-hailing", ["Matching service", "Google Maps"]],
    ["iot-telemetry", [null, null]],
    ["resilient-api", ["PostgreSQL", "Twilio"]],
    ["retry-storm", ["PostgreSQL", "PostgreSQL"]],
  ])("%s: its buttons do what they ask about", (id, expected) => {
    const template = templates.find((item) => item.id === id)!;
    let last = 0;
    let nodes = buildTemplate(template, () => ++last, { x: 0, y: 0 }).nodes as AppNode[];
    const { edges } = buildTemplate(template, ((n) => () => ++n)(0), { x: 0, y: 0 });
    const broke = template.tries.map((_, index) => {
      const next = nextTry(nodes)!;
      expect(next.index).toBe(index);
      const load = next.item.load ?? STEADY;
      const outages = next.down ? [{ id: next.down, from: 60, until: 120 }] : [];
      const playing = { load, outages, second: 50, both: !!next.item.both };
      nodes = nodes.map((node) => ({ ...node, data: { ...node.data, ...next.set.get(node.id) } }) as AppNode);
      if (next.down || next.item.load) {
        expect(progressOf(next, nodes, playing)).toBe("doing");
        expect(progressOf(next, nodes, { ...playing, load: STEADY, outages: [] })).toBe("waiting");
      }
      expect(progressOf(next, nodes, { ...playing, second: next.item.answer ?? 70 })).toBe("seen");
      const result = recordRun(resolveGraph(fromTopology(nodes, edges)), load, outages);
      const names = new Map(nodes.map((node) => [node.id, String(node.data.label)]));
      nodes = nodes.map((node) =>
        node.id === next.note ? ({ ...node, data: { ...node.data, tried: [...next.tried, index] } } as AppNode) : node,
      );
      const { problem } = findingsOf(result, names);
      return problem ? names.get(problem.id) : null;
    });
    expect(broke).toEqual(expected);
    expect(nextTry(nodes)).toBeNull();
  });

  it("knows designs from before by the title of their note, until closed", () => {
    const template = templates.find((item) => item.id === "chat-app")!;
    let last = 0;
    const { nodes } = buildTemplate(template, () => ++last, { x: 0, y: 0 });
    const having = (change: object) =>
      nodes.map((node) => (node.type === "note" ? { ...node, data: { ...node.data, ...change } } : node)) as AppNode[];
    expect(nextTry(having({ tries: undefined, text: "# Chat app\n\n- [ ] Mine" }))?.index).toBe(0);
    expect(nextTry(having({ tries: undefined, text: "# My notes" }))).toBeNull();
    expect(nextTry(having({ tries: NO_TRIES }))).toBeNull();
  });

  it("skips what can't be done any more", () => {
    const template = templates.find((item) => item.id === "saas-starter")!;
    let last = 0;
    const nodes = buildTemplate(template, () => ++last, { x: 0, y: 0 }).nodes as AppNode[];
    const without = nodes
      .filter(({ data }) => data.label !== "Clerk")
      .map((node) => (node.type === "note" ? { ...node, data: { ...node.data, tried: [0] } } : node) as AppNode);
    expect(nextTry(without)).toBeNull();
  });

  it.each([
    ["three-tier-web-app", "PostgreSQL", "full"],
    ["saas-starter", "Supabase", "full"],
    ["ai-assistant", "Claude", "limit"],
    ["url-shortener", "PostgreSQL", "full"],
    ["chat-app", "WebSocket server", "full"],
    ["social-feed", "Posts", "full"],
    ["video-streaming", "Catalog API", "full"],
    ["mpesa-checkout", "Callback API", "full"],
    ["order-pipeline", "API gateway", "limit"],
    ["ride-hailing", "Matching service", "full"],
    ["iot-telemetry", null, undefined],
    ["resilient-api", "PostgreSQL", "timeout"],
  ])("%s: a 3× spike breaks %s first", (id, name, cause) => {
    expect(run(id, SPIKE)).toMatchObject({ breaks: name, cause });
  });

  it.each(templates.map((item) => item.id))("%s answers everyone at first", (id) => {
    const { summary } = run(id, STEADY);
    expect(summary!.successRate).toBeGreaterThan(0.999);
  });

  it.each(templates.map((item) => item.id))("%s has no line that keeps growing at first", (id) => {
    const { frames, graph } = run(id, STEADY);
    for (const node of graph.nodes) {
      const [early, late] = [150, 300].map((second) => frames[second - 1].nodes[node.id].queue);
      expect(late).toBeLessThanOrEqual(early + 1);
    }
  });

  // Two are about a service that fails now and then, whatever the traffic.
  it.each(templates.map((item) => item.id))("%s loses nothing at first", (id) => {
    expect(["errors", undefined]).toContain(run(id, STEADY).cause);
  });

  it.each(["url-shortener", "saas-starter"])(
    "%s, on the home page, breaks and one fix is enough",
    (id) => {
      const { graph, findings } = run(id, SPIKE);
      const { problem } = findings;
      expect(problem!.fix?.kind).toBe("grow");
      const target = problem!.fix!.id;
      const capacity = findSize("capacity", target, graph, SPIKE, [], problem!.id)!;
      const nodes = graph.nodes.map((node) =>
        node.id === target ? { ...node, capacity } : node,
      );
      const fixed = recordRun({ ...graph, nodes }, SPIKE);
      expect(findingsOf(fixed, new Map()).problem).toBeNull();
      expect(fixed.summary!.lost + fixed.summary!.dropped).toBe(0);
    },
  );

  it("three-tier: Redis hides most of the reads from PostgreSQL", () => {
    const normal = run("three-tier-web-app", STEADY);
    expect(normal.at("PostgreSQL", 50).offered / 2000).toBeLessThan(0.1);
    const less = run("three-tier-web-app", STEADY, {
      change: { Redis: { hitRatio: 0.4 } },
    });
    expect(less.breaks).toBe("PostgreSQL");
  });

  it("three-tier: the other server takes over once the load balancer notices", () => {
    const down = run("three-tier-web-app", STEADY, { down: "API server 1" });
    expect(down.answered(64)).toBeLessThan(0.85);
    expect(down.answered(100)).toBeCloseTo(1, 6);
    expect(down.findings.problem!.why).toContain("sent the rest to API server 2");
  });

  it.each([
    ["url-shortener", "Click counter", /^Up to \S+ waited in Kafka, gone by /],
    ["order-pipeline", "Worker", /^Up to \S+ waited in AWS SQS, gone by /],
    ["order-pipeline", "Stripe", /^Up to \S+ waited in AWS SQS, gone by /],
    ["social-feed", "Timelines", /^Older posts answered its requests in the meantime\.$/],
    ["iot-telemetry", "PagerDuty", /^Up to 60 waited in Alerts, gone by /],
  ])("%s: says how it gets through without %s", (id, name, why) => {
    const { breaks, findings } = run(id, STEADY, { down: name });
    expect(breaks).toBeNull();
    expect(findings.calm.title).toBe(`Nothing is lost while ${name} is down`);
    expect(findings.calm.why).toMatch(why);
  });

  it("saas: only signing in stops without Clerk", () => {
    const down = run("saas-starter", STEADY, { down: "Clerk" });
    expect(down.answered(100)).toBeCloseTo(0.9, 6);
  });

  it("ai: the model takes almost all of the time", () => {
    const total = run("ai-assistant", STEADY).at("People", 50).latencyMs;
    expect(2500 / total).toBeGreaterThan(0.9);
  });

  it("url: clicks wait, and redirects survive without the counter", () => {
    const spike = run("url-shortener", SPIKE);
    expect(spike.peak("Kafka", waiting)).toBeGreaterThan(100_000);
    expect(spike.peak("Kafka", refused)).toBe(0);
    const down = run("url-shortener", STEADY, { down: "Click counter" });
    expect(down.answered(100)).toBeCloseTo(1, 6);
  });

  it("chat: more servers start too late for a spike, and in time for a ramp", () => {
    const spike = run("chat-app", SPIKE);
    expect(spike.findings.problem!.why).toBe("It adds copies by itself, but new ones take time to start. 89.5K requests were lost.");
    expect(spike.peak("WebSocket server", (now) => now.copies!)).toBeGreaterThan(4);
    const ramp = run("chat-app", { kind: "ramp", startS: 60, durationS: 120, from: 1, to: 3 });
    expect(ramp).toMatchObject({ breaks: "Kafka", cause: "behind" });
    expect(ramp.summary!.dropped + ramp.summary!.lost).toBe(0);
    expect(ramp.peak("WebSocket server", (now) => now.copies!)).toBeGreaterThan(4);
    expect(ramp.findings.growth!.steps[0].text).toMatch(/^It is getting busy, so it adds/);
  });

  it("chat: with more copies, only the delivery worker falls behind", () => {
    const more = run("chat-app", SPIKE, {
      change: { "WebSocket server": { instances: 6 } },
    });
    expect(more.breaks).toBeNull();
    expect(more.peak("Kafka", waiting)).toBeGreaterThan(100_000);
    expect(more.at("Delivery worker", 100).utilization).toBe(1);
    expect(more.findings.calm.why).toMatch(/^Up to \S+ waited in Kafka, gone by [34]:\d\d\.$/);
  });

  it("social: posting fails in a spike, and the older posts cover for the timelines", () => {
    const spike = run("social-feed", SPIKE);
    expect(spike.peak("Timelines", refused)).toBe(0);
    expect(spike.peak("Older posts", refused)).toBe(0);
    const down = run("social-feed", STEADY, { down: "Timelines" });
    expect(down.answered(100)).toBeCloseTo(1, 2);
    expect(down.at("Older posts", 100).offered).toBeGreaterThan(down.at("Older posts", 50).offered * 15);
  });

  it("video: the CDN copes, and shields the files", () => {
    expect(run("video-streaming", SPIKE).peak("Cloudflare CDN", refused)).toBe(0);
    const files = (options?: Options) =>
      run("video-streaming", STEADY, options).at("Video files", 50).offered;
    const less = files({ change: { "Cloudflare CDN": { hitRatio: 0.8 } } });
    expect(Math.round(less / files())).toBe(4);
  });

  it("m-pesa: the breaker stops calls while M-Pesa is down", () => {
    const { frames } = run("mpesa-checkout", STEADY, { down: "M-Pesa (Daraja)" });
    const stopped = frames.map((frame) => frame.totals.shortCircuited);
    expect(Math.max(...stopped)).toBeGreaterThan(50);
  });

  it("orders: they wait for the worker, and none are lost", () => {
    const down = run("order-pipeline", STEADY, { down: "Worker" });
    expect(down.at("AWS SQS", 120).queue).toBeGreaterThan(3500);
    expect(down.at("AWS SQS", 265).queue).toBeLessThan(1);
    expect(down.answered(100)).toBeCloseTo(1, 6);
    expect(down.summary!.lost).toBe(0);
  });

  it("orders: without Stripe they go back in the queue, and all get done later", () => {
    const down = run("order-pipeline", STEADY, { down: "Stripe" });
    expect(down.at("AWS SQS", 120).queue).toBeGreaterThan(3000);
    expect(down.at("AWS SQS", 290).queue).toBeLessThan(10);
    expect(down.summary!.lost).toBe(0);
    expect(down.summary!.shortCircuited).toBeGreaterThan(50);
  });

  it("orders: a queue that fills up because Stripe fails says so", () => {
    const { problem } = run("order-pipeline", STEADY, {
      change: { "AWS SQS": { buffer: 1000 }, Stripe: { failRate: 1 } },
    }).findings;
    expect(problem!.why).toMatch(/^Every job Worker takes fails because of Stripe and goes back/);
    expect(problem!.fix).toBeNull();
  });

  it("ride: new trips fail without Google Maps", () => {
    const down = run("ride-hailing", STEADY, { down: "Google Maps" });
    expect(down.breaks).toBe("Google Maps");
    expect(down.answered(100)).toBeLessThan(0.95);
  });

  it("iot: a spike waits in Kafka, and readings are stored without PagerDuty", () => {
    const spike = run("iot-telemetry", SPIKE);
    expect(spike.peak("Kafka", waiting)).toBeGreaterThan(1_000_000);
    const down = run("iot-telemetry", STEADY, { down: "PagerDuty" });
    expect(down.at("Alerts", 100).queue).toBeGreaterThan(30);
    expect(down.at("Alerts", 185).queue).toBeLessThan(1);
    expect(down.summary!.lost).toBe(0);
    expect(down.peak("TimescaleDB", refused)).toBe(0);
  });

  it("retry storm: after a short spike only the shop with a limit recovers", () => {
    const template = templates.find(({ id }) => id === "retry-storm")!;
    const after = [template, { ...template, ...template.beside! }].map((design) => {
      const { nodes, edges } = buildTemplate({ ...design, beside: undefined }, ((n) => () => ++n)(0), { x: 0, y: 0 });
      const result = recordRun(resolveGraph(fromTopology(nodes, edges)), template.tries[0].load!);
      const at = (second: number) => result.frames[second - 1].totals.goodput;
      return { lasting: findingsOf(result, new Map()).lasting !== null, answered: [50, 125, 300].map(at) };
    });
    expect(after[0]).toEqual({ lasting: true, answered: [150, 0, 0].map((n) => expect.closeTo(n, 0)) });
    expect(after[1]).toEqual({ lasting: false, answered: [150, 150, 150].map((n) => expect.closeTo(n, 0)) });
  });

  it("resilient: at 80% errors, retries double the calls", () => {
    const { peak } = run("resilient-api", STEADY, {
      change: { Twilio: { failRate: 0.8 } },
    });
    const calls = peak("Twilio", (frame) => frame.offered) / 40;
    expect(calls).toBeGreaterThan(1.9);
    expect(calls).toBeLessThan(3);
    const { why } = run("resilient-api", STEADY, { change: { Twilio: { failRate: 0.8 } } }).findings.problem!;
    expect(why).toMatch(/The circuit breaker held back \S+ more calls\.$/);
  });
});
