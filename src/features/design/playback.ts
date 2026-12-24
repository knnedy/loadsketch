import { createStore } from "zustand/vanilla";
import { SECONDS } from "@/lib/simulation/run-settings";

export const SPEEDS = [1, 5, 20] as const;
export type Speed = (typeof SPEEDS)[number];

// Just before the spike, so the first thing people see is the change.
const START = 45;

export interface Playback {
  second: number;
  playing: boolean;
  speed: Speed;
  toggle: () => void;
  seek: (second: number) => void;
  setSpeed: (speed: Speed) => void;
  tick: () => void;
}

// Time lives apart from the diagram, so a passing second only redraws what
// shows it.
export const createPlayback = () =>
  createStore<Playback>()((set, get) => ({
    second: START,
    playing: true,
    speed: 5,
    toggle: () => set({ playing: !get().playing }),
    seek: (second) =>
      set({ second: Math.min(SECONDS, Math.max(1, second)), playing: false }),
    setSpeed: (speed) => set({ speed }),
    tick: () => {
      const { second } = get();
      set({ second: second >= SECONDS ? 1 : second + 1 });
    },
  }));
