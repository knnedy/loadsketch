import { MAX_ID_LENGTH, MAX_NODES } from "@/lib/topology/limits";
import { STEADY, normalizeProfile, type LoadProfile } from "./load-profile";

// How a diagram is run, saved with the project and shown on its share link.
export interface RunSettings {
  profile: LoadProfile;
  // Ids of killed nodes.
  down: string[];
}

const KINDS = new Set(["constant", "spike", "step", "ramp"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Treats input as untrusted: anything unusable falls back to a steady load
// with every node up. `nodeIds` drops faults on nodes that are not there.
export function sanitizeRunSettings(
  raw: unknown,
  nodeIds?: ReadonlySet<string>,
): RunSettings {
  const settings = isRecord(raw) ? raw : {};
  const profile =
    isRecord(settings.profile) && KINDS.has(String(settings.profile.kind))
      ? normalizeProfile(settings.profile as LoadProfile)
      : STEADY;
  const down = (Array.isArray(settings.down) ? settings.down : [])
    .slice(0, MAX_NODES)
    .filter(
      (id): id is string =>
        typeof id === "string" &&
        id.length <= MAX_ID_LENGTH &&
        (!nodeIds || nodeIds.has(id)),
    );
  return { profile, down: [...new Set(down)] };
}
