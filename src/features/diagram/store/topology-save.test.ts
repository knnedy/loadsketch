import { expect, it } from "vitest";
import { parseTopology, serializeTopology } from "@/lib/topology/io";
import type { RunSettings } from "@/lib/simulation/run-settings";
import type { AppNode } from "@/lib/topology/types";
import { createTopologyStore } from "./topology-store";

const component = (id: string): AppNode => ({
  id,
  type: "component",
  position: { x: 10, y: 20 },
  data: { componentId: "postgresql", label: "Orders", category: "database" },
});

it("keeps a diagram edited through the store", () => {
  const store = createTopologyStore({
    nodes: [component("a"), component("b")],
    edges: [],
  });
  const state = () => store.getState();
  state().addGroup();
  state().addNote();
  const groupId = state().nodes.find((n) => n.type === "group-container")!.id;
  const noteId = state().nodes.find((n) => n.type === "note")!.id;
  state().updateNoteText(noteId, "## Hi");
  state().reparentNode("a", groupId, { x: 200, y: 200 });
  state().updateNodeConfig("a", {
    capacity: 10,
    instances: 2,
    buffer: 5,
    hitRatio: 0.5,
    fanout: "split",
    latencyMs: 3,
    failRate: 0.1,
    rps: 7,
    timeoutMs: 100,
    rateLimit: 9,
    rateBurst: 4,
  });
  state().onConnect({
    source: "a",
    target: "b",
    sourceHandle: "out",
    targetHandle: "in",
  });
  const edgeId = state().edges[0].id;
  state().updateEdgeLabel(edgeId, "HTTP");
  state().updateEdgeDirection(edgeId, "bidirectional");
  state().updateEdgeShare(edgeId, 0.4);
  state().updateEdgeRetry(edgeId, { retries: 2, retryLimit: 0.1, backoffMs: 50 });
  state().updateEdgeBreaker(edgeId, {
    breakerThreshold: 0.3,
    breakerCooldownMs: 900,
  });

  const { nodes, edges } = state();
  const run: RunSettings = {
    profile: { kind: "step", startS: 5, factor: 3 },
    outages: [{ id: "b", from: 30, until: 90 }],
  };
  expect(parseTopology(serializeTopology(nodes, edges, run))).toEqual({
    nodes: nodes.map((node) =>
      node.type === "component" ? { ...node, width: 176, height: 104 } : node,
    ),
    edges,
    run,
  });
  // Files from before run settings were exported.
  expect(parseTopology(serializeTopology(nodes, edges)).run).toEqual({
    profile: { kind: "constant" },
    outages: [],
  });
});
