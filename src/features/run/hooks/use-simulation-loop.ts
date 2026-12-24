"use client";

import { useEffect } from "react";
import { DT } from "@/lib/simulation/step";
import {
  useSimulationStore,
  useSimulationStoreApi,
} from "../store/simulation-provider";

// A background tab can pause animation frames for seconds. Capping the
// elapsed time per frame stops that turning into one enormous catch-up.
const MAX_FRAME_SECONDS = 0.1;

// Engine time allowed per frame, about half of one at 60 fps, so the page
// stays responsive on large diagrams. Runs then go slower than asked.
const FRAME_BUDGET_MS = 8;

const MEASURE_MS = 1000;
const KEEPING_UP = 0.9;

export function useSimulationLoop() {
  const simulation = useSimulationStoreApi();
  const running = useSimulationStore((s) => s.status === "running");

  useEffect(() => {
    if (!running) return;

    let frameId = 0;
    let last = performance.now();
    let owed = 0;
    let windowStart = last;
    let windowTicks = 0;
    let windowSpeed = simulation.getState().speed;

    function measure(now: number) {
      const { speed, setReachedSpeed } = simulation.getState();
      const elapsed = now - windowStart;
      const restarted = speed !== windowSpeed || now - last > MEASURE_MS / 2;
      if (!restarted && elapsed < MEASURE_MS) return;
      if (!restarted) {
        const reached = (windowTicks * DT * 1000) / elapsed;
        setReachedSpeed(reached < speed * KEEPING_UP ? reached : null);
      }
      windowStart = now;
      windowTicks = 0;
      windowSpeed = speed;
    }

    function frame(now: number) {
      measure(now);
      const elapsed = Math.min((now - last) / 1000, MAX_FRAME_SECONDS);
      last = now;
      owed += (elapsed * simulation.getState().speed) / DT;

      const ticks = Math.floor(owed);
      if (ticks > 0) {
        const done = simulation.getState().advance(ticks, FRAME_BUDGET_MS);
        windowTicks += done;
        // Ticks that did not fit are skipped, or they would pile up.
        owed = done < ticks ? 0 : owed - ticks;
      }
      frameId = requestAnimationFrame(frame);
    }

    frameId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameId);
      simulation.getState().setReachedSpeed(null);
    };
  }, [running, simulation]);
}
