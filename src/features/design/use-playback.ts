"use client";

import { useEffect, useMemo, useState } from "react";
import type { LoadProfile } from "@/lib/simulation/load-profile";
import { recordRun, SECONDS, type Overrides } from "./scene";

const SPEED = 6;
// Just before the spike, so the first thing people see is the change.
const START = 48;

// One recorded run and a playhead that loops over it.
export function usePlayback(overrides: Overrides, profile: LoadProfile) {
  const run = useMemo(() => recordRun(overrides, profile), [overrides, profile]);
  const [second, setSecond] = useState(START);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSecond((now) => (now >= SECONDS ? 1 : now + 1));
    }, 1000 / SPEED);
    return () => clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      const free =
        target === document.body ||
        (target instanceof HTMLInputElement && target.type === "range");
      if (event.key !== " " || !free) return;
      event.preventDefault();
      setPlaying((now) => !now);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return {
    ...run,
    frame: run.frames[second - 1],
    second,
    playing,
    toggle: () => setPlaying(!playing),
    seek: (value: number) => {
      setPlaying(false);
      setSecond(value);
    },
  };
}

export type Playback = ReturnType<typeof usePlayback>;
