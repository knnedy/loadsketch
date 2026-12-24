"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createState, step } from "@/lib/simulation/step";
import type { Frame } from "@/lib/simulation/types";
import { buildScene } from "./scene";

const HISTORY = 40;
const UPDATE_MS = 100;
const TICKS_PER_UPDATE = 4;

// Runs the engine continuously at 4x while a fader changes the load.
export function useLiveRun(load: number) {
  const scene = useMemo(() => buildScene(), []);
  const [frames, setFrames] = useState<Frame[]>([]);
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    let state = createState();
    const timer = setInterval(() => {
      if (document.hidden) return;
      let frame: Frame | null = null;
      for (let i = 0; i < TICKS_PER_UPDATE; i++) {
        const result = step(scene.graph, scene.order, state, loadRef.current);
        state = result.state;
        frame = result.frame;
      }
      const latest = frame;
      if (latest) setFrames((past) => [...past.slice(1 - HISTORY), latest]);
    }, UPDATE_MS);
    return () => clearInterval(timer);
  }, [scene]);

  return { graph: scene.graph, frames };
}
