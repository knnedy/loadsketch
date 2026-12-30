import { componentCatalog } from "@/lib/catalog/components";
import { profileFor } from "@/lib/simulation/profiles";
import measured from "@/lib/simulation/reference/agreement.json";
import { kindOf } from "@/lib/topology/kinds";

// Everything here was measured by the tests of the engine, which write that file
// and fail when it no longer fits.

export interface Played {
  id: string;
  ours: { successRate: number; answered: number[] };
  each: { successRate: number; answered: number[] };
}
export const played: Played[] = measured.runs;
export const bursts = measured.bursts;

export type Measure = "answered" | "typical" | "slowest";

// How far one design is off: in points for what is answered, in percent for times.
export interface Gap {
  name: string;
  off: number;
}
export interface Group {
  about: string;
  gaps: Record<Measure, Gap[]>;
}

const ABOUT: Record<string, string> = {
  load: "Traffic up to a limit, and past it",
  calls: "Slow calls, and callers that give up",
  full: "Busy servers before a full database",
  groups: "Some answers fast, others slow",
  balancer: "A server down behind a load balancer",
  cache: "A cache that fails and fills again",
  copies: "Some copies go down",
  slow: "Something gets slow for a while",
  database: "Read copies of a database",
  scaling: "Copies that are added by themselves",
};

interface Times {
  p50?: number;
  p99?: number;
}
const apart = (name: string, ours: Times, each: Times, key: keyof Times): Gap[] =>
  ours[key] && each[key] ? [{ name, off: (ours[key] / each[key] - 1) * 100 }] : [];

export const groups: Group[] = Object.entries(ABOUT).map(([key, about]) => {
  const designs = measured.designs.filter((design) => design.about === key);
  return {
    about,
    gaps: {
      answered: designs.map(({ name, ours, each }) => ({ name, off: (ours.successRate - each.successRate) * 100 })),
      typical: designs.flatMap(({ name, ours, each }) => apart(name, ours, each, "p50")),
      slowest: designs.flatMap(({ name, ours, each }) => apart(name, ours, each, "p99")),
    },
  };
});

// Rounded up, so it never sounds better than it is.
export const mostOff = (gaps: Gap[]) => Math.ceil(Math.max(...gaps.map(({ off }) => Math.abs(off))) * 10 - 1e-6) / 10;
export const worst = (measure: Measure) => Math.ceil(mostOff(groups.flatMap(({ gaps }) => gaps[measure])));
export const designs = measured.designs.length;

// Goals like "99% within 300 ms", asked of each of those designs. The tests fail when
// one is called met or missed and isn't.
export const goals = {
  each: measured.goals.tried / designs,
  close: Math.ceil((measured.goals.close / measured.goals.tried) * 100),
};

export interface Published {
  id: string;
  label: string;
  icon: string;
  kind: string;
  says: string;
  url: string;
}
export const components = componentCatalog.length;
// The ones most people know come first.
const KNOWN = ["postgresql", "kafka", "redis", "aws-lambda", "stripe", "dynamodb", "s3", "nodejs", "openai"];
const rank = ({ id }: Published) => (KNOWN.includes(id) ? KNOWN.indexOf(id) : KNOWN.length);
export const published: Published[] = componentCatalog.flatMap(({ id, label, icon, category }) => {
  const { source } = profileFor(id, category);
  return source ? [{ id, label, icon, kind: kindOf(category), says: source.says, url: source.url }] : [];
}).sort((a, b) => rank(a) - rank(b));
