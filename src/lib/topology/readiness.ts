import { fromTopology } from "@/lib/simulation/from-topology";
import { orderGraph, sendersIn, untestedIn } from "@/lib/simulation/graph";
import { resolveGraph } from "@/lib/simulation/presets";
import { entryOf, sends } from "./entry";
import type { AppEdge, AppNode, TopologyNodeData } from "./types";

export type IssueSeverity = "error" | "warning";

export interface ReadinessIssue {
  id: string;
  severity: IssueSeverity;
  message: string;
  nodeId?: string;
  // What one button can do about it.
  fix?: "client" | "link" | "next";
}

export interface Readiness {
  componentCount: number;
  issues: ReadinessIssue[];
  errorCount: number;
  warningCount: number;
  canRun: boolean;
}

const EMPTY: Readiness = {
  componentCount: 0,
  issues: [],
  errorCount: 0,
  warningCount: 0,
  canRun: false,
};

const MAX_NAMED = 4;

function describeCycle(cycle: string[], components: AppNode[]): string {
  const labels = new Map(
    components.map((n) => [n.id, (n.data as TopologyNodeData).label]),
  );
  const names = cycle.slice(0, MAX_NAMED).map((id) => labels.get(id) ?? id);
  if (cycle.length > MAX_NAMED) names.push("…");
  const path = [...names, names[0]].join(" → ");
  return `Synchronous calls form a loop: ${path}. Make one of them async, or put a queue in between.`;
}

// Every client sends, but nothing gets it.
function nowhere(nodes: AppNode[], edges: AppEdge[]): ReadinessIssue {
  const issue = { id: "nowhere", severity: "error" } as const;
  const clients = nodes.filter(sends);
  const [{ id, data }] = clients;
  const entry = entryOf(nodes, edges);
  if (!entry) return { ...issue, message: `Add what ${data.label} calls, such as an API server.`, fix: "next" };
  const linked = edges.some(({ source, target }) => source === id && target === entry.id);
  return {
    ...issue,
    message: `The traffic from ${clients.length > 1 ? "your clients" : data.label} doesn't get anywhere yet.`,
    ...(linked ? { nodeId: id } : { fix: "link" }),
  };
}

export function analyzeReadiness(
  nodes: AppNode[],
  edges: AppEdge[],
): Readiness {
  const components = nodes.filter((n) => n.type === "component");
  if (components.length === 0) return EMPTY;

  const connected = new Set<string>();
  for (const edge of edges) {
    connected.add(edge.source);
    connected.add(edge.target);
  }

  const issues: ReadinessIssue[] = [];

  if (!components.some(sends)) {
    issues.push({
      id: "no-traffic-source",
      severity: "error",
      message: "Every run starts with a client, which sends the requests.",
      fix: "client",
    });
  } else {
    // The engine decides what can run, so the UI and the engine can't disagree.
    const graph = resolveGraph(fromTopology(nodes, edges));
    const ordered = orderGraph(graph);
    if (!sendersIn(graph).length) {
      issues.push(nowhere(nodes, edges));
    } else if (!ordered.ok) {
      issues.push({
        id: "graph",
        severity: "error",
        message: ordered.cycle
          ? describeCycle(ordered.cycle, components)
          : ordered.error,
        nodeId: ordered.cycle?.[0],
      });
    } else {
      // Only where it starts, because all that follows is cut off with it.
      const called = new Set(edges.map(({ target }) => target));
      const names = new Map(components.map((node) => [node.id, (node.data as TopologyNodeData).label]));
      for (const { id } of untestedIn(graph)) {
        if (called.has(id) || !connected.has(id)) continue;
        issues.push({ id: `cut-off-${id}`, severity: "warning", message: `No traffic gets to ${names.get(id)}.`, nodeId: id });
      }
    }
  }

  for (const node of components) {
    const data = node.data as TopologyNodeData;

    if (components.length > 1 && !connected.has(node.id)) {
      issues.push({
        id: `disconnected-${node.id}`,
        severity: "warning",
        message: `${data.label} isn't connected to anything.`,
        nodeId: node.id,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  return {
    componentCount: components.length,
    issues: [...issues].sort(
      (a, b) => Number(b.severity === "error") - Number(a.severity === "error"),
    ),
    errorCount,
    warningCount: issues.length - errorCount,
    canRun: errorCount === 0,
  };
}
