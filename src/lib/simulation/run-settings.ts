import { MAX_ID_LENGTH, MAX_NODES } from "@/lib/topology/limits";
import { STEADY, normalizeProfile, type LoadProfile } from "./load-profile";

// How long a run lasts.
export const SECONDS = 300;

// A component that is broken on purpose, in seconds of the run. It is down, unless
// it only loses some copies or gets slow.
export interface Outage {
  id: string;
  from: number;
  until: number;
  // How many copies, when it isn't all of them.
  copies?: number;
  // How many times as long each request takes.
  slow?: number;
}

// How a diagram is run, saved with the project and shown on its share link.
export interface RunSettings {
  profile: LoadProfile;
  outages: Outage[];
  // Which design is tested, when there are more on the canvas.
  design?: number | "all";
}

const MOST_LOST = 10_000;
// As slow as a run can make something.
export const MOST_SLOW = 100;
const KINDS = new Set(["constant", "spike", "step", "ramp"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const second = (value: unknown, min: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(SECONDS, Math.max(min, value))
    : fallback;

// Older projects only stored which components were down, for the whole run.
function outageOf(raw: unknown): Outage | null {
  const { id, from, until, copies, slow } = isRecord(raw) ? raw : ({ id: raw } as Record<string, unknown>);
  if (typeof id !== "string" || !id || id.length > MAX_ID_LENGTH) return null;
  const start = Math.min(SECONDS - 1, second(from, 0, 0));
  const some = typeof copies === "number" && copies >= 1 && copies <= MOST_LOST;
  return {
    id,
    from: start,
    until: second(until, start + 1, SECONDS),
    ...(some && { copies: Math.round(copies) }),
    ...(!some && typeof slow === "number" && slow > 1 && { slow: Math.min(MOST_SLOW, slow) }),
  };
}

// Treats input as untrusted: anything unusable falls back to a steady load
// with every node up. `nodeIds` drops outages of nodes that are not there.
export function sanitizeRunSettings(
  raw: unknown,
  nodeIds?: ReadonlySet<string>,
): RunSettings {
  const settings = isRecord(raw) ? raw : {};
  const profile =
    isRecord(settings.profile) && KINDS.has(String(settings.profile.kind))
      ? normalizeProfile(settings.profile as LoadProfile)
      : STEADY;
  const stored = settings.outages ?? settings.down;
  const outages = new Map<string, Outage>();
  for (const item of Array.isArray(stored) ? stored.slice(0, MAX_NODES) : []) {
    const outage = outageOf(item);
    if (!outage || outages.has(outage.id)) continue;
    if (!nodeIds || nodeIds.has(outage.id)) outages.set(outage.id, outage);
  }
  const { design } = settings;
  const known = design === "all" || (Number.isInteger(design) && Number(design) >= 0 && Number(design) <= MAX_NODES);
  return { profile, outages: [...outages.values()], ...(known && { design: design as RunSettings["design"] }) };
}
