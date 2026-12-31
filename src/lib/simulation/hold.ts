import type { SimNode } from "./types";

// A request takes a place from the moment work on it starts until everything it
// called has answered. So slow calls fill a server that has plenty of power left.

export const placesOf = (node: SimNode, copies: number) =>
  node.atOnce > 0 && node.role === "service" ? node.atOnce * copies : Infinity;

// How many a second one copy finishes, with that many at once.
export function finishes(
  power: number,
  { role, atOnce, latencyMs }: Pick<SimNode, "role" | "atOnce" | "latencyMs">,
) {
  if (role !== "service" || !(atOnce > 0) || !(latencyMs > 0)) return power;
  return Math.min(power, (atOnce * 1000) / latencyMs);
}

// It has power left when every place is taken, even if it waits for nobody.
export const byPlaces = (node: SimNode) => node.atOnce > 0 && node.capacity < node.power;

// The share of what was in hand that is still there a while later, when requests
// take `holdS` on average.
const still = (holdS: number, seconds: number) => (holdS > 0 ? Math.exp(-seconds / holdS) : 0);

// How many can start in that time without going over the number of places.
export function mostToStart(held: number, places: number, holdS: number, seconds: number) {
  if (!Number.isFinite(places)) return Infinity;
  if (!(holdS > 0)) return Infinity;
  const left = still(holdS, seconds);
  return Math.max(0, ((places - held * left) * seconds) / (holdS * (1 - left)));
}

// What is in hand after that time.
export function heldAfter(held: number, started: number, holdS: number, seconds: number) {
  const left = still(holdS, seconds);
  return held * left + (started / seconds) * holdS * (1 - left);
}
