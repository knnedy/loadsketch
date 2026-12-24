import type { PresetKey } from "@/lib/simulation/presets";

export type FieldKey =
  | "capacity"
  | "rps"
  | "hitRatio"
  | "buffer"
  | "timeoutMs"
  | "rateLimit"
  | "fanout"
  | "latencyMs"
  | "failRate";

export const OVERRIDE_KEYS = [
  "capacity",
  "instances",
  "buffer",
  "hitRatio",
  "fanout",
  "latencyMs",
  "failRate",
  "rps",
  "timeoutMs",
  "rateLimit",
  "rateBurst",
] as const;

export const FIELD_KEYS: Record<
  FieldKey,
  readonly (typeof OVERRIDE_KEYS)[number][]
> = {
  capacity: ["capacity", "instances"],
  rps: ["rps"],
  hitRatio: ["hitRatio"],
  buffer: ["buffer"],
  timeoutMs: ["timeoutMs"],
  rateLimit: ["rateLimit", "rateBurst"],
  fanout: ["fanout"],
  latencyMs: ["latencyMs"],
  failRate: ["failRate"],
};

interface Layout {
  sections: { title: string; fields: FieldKey[] }[];
  advanced: FieldKey[];
}

const SERVICE_LAYOUT: Layout = {
  sections: [{ title: "Capacity", fields: ["capacity"] }],
  advanced: ["buffer", "timeoutMs", "rateLimit", "latencyMs", "failRate"],
};

const QUEUEING_LAYOUT: Layout["sections"] = [
  { title: "Capacity", fields: ["capacity"] },
  { title: "Queueing", fields: ["buffer", "timeoutMs"] },
];

export const LAYOUT: Record<PresetKey, Layout> = {
  client: {
    sections: [{ title: "Traffic", fields: ["rps"] }],
    advanced: [],
  },
  cache: {
    sections: [
      { title: "Capacity", fields: ["capacity"] },
      { title: "Behaviour", fields: ["hitRatio"] },
    ],
    advanced: ["buffer", "timeoutMs", "rateLimit", "latencyMs", "failRate"],
  },
  loadBalancer: {
    sections: [
      { title: "Capacity", fields: ["capacity"] },
      { title: "Routing", fields: ["fanout"] },
      { title: "Rate limiting", fields: ["rateLimit"] },
    ],
    advanced: ["latencyMs", "failRate"],
  },
  gateway: {
    sections: [
      { title: "Capacity", fields: ["capacity"] },
      { title: "Rate limiting", fields: ["rateLimit"] },
    ],
    advanced: ["buffer", "timeoutMs", "latencyMs", "failRate"],
  },
  compute: SERVICE_LAYOUT,
  database: {
    sections: QUEUEING_LAYOUT,
    advanced: ["rateLimit", "latencyMs", "failRate"],
  },
  queue: { sections: QUEUEING_LAYOUT, advanced: ["rateLimit", "failRate"] },
  external: {
    sections: [{ title: "Behaviour", fields: ["latencyMs", "failRate"] }],
    advanced: ["rateLimit"],
  },
};
