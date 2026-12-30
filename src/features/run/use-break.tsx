"use client";

import type { ReactNode } from "react";
import { CopyMinus, Hourglass, Power, PowerOff } from "lucide-react";
import { useNow, useRun } from "./run-provider";

const SLOWER = 5;

export interface Way {
  label: string;
  // What it means, where there is room for it.
  says: string;
  icon: ReactNode;
  run: () => void;
}

// The ways to break one component, or the way back when it is broken. The same
// everywhere: on its card, in its menu and in its settings.
export function useBreak(id: string) {
  const { config, now } = useNow(id);
  const outage = useRun((s) => s.outages.find((item) => item.id === id));
  const breakIt = useRun((s) => s.breakIt);
  const bringBack = useRun((s) => s.bringBack);
  const copies = config ? Math.max(config.instances, (now?.copies ?? 0) + (now?.lost ?? 0)) : 1;
  const rest = copies - 1;
  const ways: Way[] = [
    ...(copies > 1
      ? [{
          label: config?.oneWriter ? "Lose one read copy" : "Lose one copy",
          says: rest === 1 ? "The other one stays up." : `The other ${rest.toLocaleString("en")} stay up.`,
          icon: <CopyMinus />,
          run: () => breakIt(id, { copies: 1 }),
        }]
      : []),
    {
      label: "Slow it down",
      says: `Each request takes ${SLOWER} times as long.`,
      icon: <Hourglass />,
      run: () => breakIt(id, { slow: SLOWER }),
    },
    {
      label: "Take it down",
      says: copies > 1 ? `All ${copies.toLocaleString("en")} copies stop.` : "It stops answering.",
      icon: <PowerOff />,
      run: () => breakIt(id),
    },
  ];
  const mend: Way | null = outage
    ? {
        label: outage.slow ? "Back to full speed" : "Bring it back",
        says: "",
        icon: <Power />,
        run: () => bringBack(id),
      }
    : null;
  return { ways, mend, outage, copies };
}
