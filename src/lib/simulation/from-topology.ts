import type { TopologyNodeData } from "@/lib/topology/types";
import type { EdgeInput, GraphInput, NodeInput } from "./presets";
import { profileFor } from "./profiles";

interface TopologyNodeLike {
  id: string;
  data: Record<string, unknown>;
}

interface TopologyEdgeLike {
  id: string;
  source: string;
  target: string;
  data?: Record<string, unknown>;
}

function isComponentData(
  data: Record<string, unknown>,
): data is TopologyNodeData {
  return (
    typeof data.componentId === "string" && typeof data.category === "string"
  );
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function toNodeInput(id: string, data: TopologyNodeData): NodeInput {
  const { preset, defaults, alone } = profileFor(data.componentId, data.category);
  return {
    id,
    preset,
    defaults,
    overrides: {
      capacity: data.capacity,
      instances: alone ? undefined : data.instances,
      buffer: data.buffer,
      hitRatio: data.hitRatio,
      fanout: data.fanout,
      latencyMs: data.latencyMs,
      failRate: data.failRate,
      rps: data.rps,
      timeoutMs: data.timeoutMs,
      atOnce: data.atOnce,
      rateLimit: data.rateLimit,
      rateBurst: data.rateBurst,
      // Only servers and workers offer it.
      ...(preset === "compute" && {
        maxInstances: data.maxInstances,
        targetBusy: data.targetBusy,
        startupS: data.startupS,
        quietS: data.quietS,
      }),
      ...(preset === "client" && { reading: data.reading }),
      ...(defaults.partitions && { partitions: data.partitions }),
      ...(preset === "cache" && { passesOn: data.passesOn, items: data.items }),
      ...(preset === "loadBalancer" && {
        takesOver: data.takesOver,
        noticeS: data.noticeS,
        returnS: data.returnS,
      }),
    },
  };
}

export function fromTopology(
  nodes: TopologyNodeLike[],
  edges: TopologyEdgeLike[],
): GraphInput {
  const included = new Set<string>();
  const nodeInputs: NodeInput[] = [];

  for (const node of nodes) {
    if (!isComponentData(node.data)) continue;
    included.add(node.id);
    nodeInputs.push(toNodeInput(node.id, node.data));
  }

  const edgeInputs: EdgeInput[] = [];

  for (const edge of edges) {
    if (!included.has(edge.source) || !included.has(edge.target)) continue;
    // Edge direction is a drawing choice; every edge simulates source to target.
    edgeInputs.push({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      mode: edge.data?.style === "async" ? "async" : "sync",
      share: numberOrUndefined(edge.data?.share),
      retries: numberOrUndefined(edge.data?.retries),
      retryLimit: numberOrUndefined(edge.data?.retryLimit),
      backoffMs: numberOrUndefined(edge.data?.backoffMs),
      timeoutMs: numberOrUndefined(edge.data?.timeoutMs),
      breakerThreshold: numberOrUndefined(edge.data?.breakerThreshold),
      breakerCooldownMs: numberOrUndefined(edge.data?.breakerCooldownMs),
    });
  }

  return { nodes: nodeInputs, edges: edgeInputs };
}
