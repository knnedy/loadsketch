import { componentCatalog, type ComponentDef } from "./components";

const byId = new Map(componentCatalog.map((item) => [item.id, item]));
export const componentById = (id: string) => byId.get(id);

const pick = (ids: string[]) =>
  ids.map(byId.get, byId).filter((item): item is ComponentDef => !!item);

export const basicIds = [
  "client", "load-balancer", "api-gateway", "api-server", "background-worker",
  "sql-database", "cache", "queue", "object-storage", "outside-api",
];
export const knownIds = [
  "nextjs-server", "nodejs", "aws-lambda", "postgresql", "mongodb",
  "redis", "kafka", "s3", "stripe", "openai",
];

// What the list opens with, so nobody starts at 193 components.
export const startGroups = [
  { label: "Building blocks", items: pick(basicIds) },
  { label: "Products you may know", items: pick(knownIds) },
];
