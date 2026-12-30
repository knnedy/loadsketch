"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { popup } from "@/components/menu";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { formatRateCompact } from "@/lib/simulation/capacity";
import type { Goal } from "@/lib/simulation/goal";
import type { Run } from "@/lib/simulation/recording";
import { isPart } from "@/lib/topology/kinds";
import { useRun, useRunApi } from "../run-provider";
import { hasWays, useFix } from "../use-fix";
import { ChoiceList, type Choice } from "./choice-list";

export interface Fix {
  id: string;
  // What stops failing once this keeps up.
  watch?: string;
  // The traffic a second to make room for, past what the design can take now.
  room?: number;
  // What the design has to reach. Then only what gets there counts as a fix.
  goal?: Goal;
}

// Finds what makes a component keep up. When there is more than one way, it opens
// a list of them, with what isn't enough and why.
export function FixButton({ id, watch, room, goal, className }: Fix & { className: string }) {
  const fix = useFix();
  const store = useRunApi();
  const run = useRun((s) => s.run);
  const busy = useRun((s) => s.fixing !== null);
  const ways = useTopologyStore((s) => s.nodes.some((node) => node.id === id && isPart(node) && hasWays(node.data)));
  const label = room ? "Make room for more" : ways ? (goal ? "Ways to reach it" : "Ways to fix it") : "Find the right size";
  const name = useRun((s) => s.names.get(id) ?? "");
  // They are about this run only.
  const [found, setFound] = useState<{ choices: Choice[]; run: Run } | null>(null);
  const choices = found?.run === run ? found.choices : null;
  const find = async () => {
    const choices = await fix(id, watch, !!room, goal);
    if (choices) setFound({ choices, run: store.getState().run });
  };
  const helps = choices?.filter((choice) => choice.run).length ?? 0;
  return (
    <Popover.Root open={choices !== null} onOpenChange={(open) => (open ? void find() : setFound(null))}>
      <Popover.Trigger disabled={busy} className={`${className} disabled:opacity-60`}>
        {busy ? (ways ? "Trying the ways" : "Finding the right size") : label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={14} collisionPadding={12} className="z-50 outline-none">
          <Popover.Popup className={`${popup} w-80 max-w-[calc(100vw-24px)]`}>
            <Popover.Title className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">
              {helps > 1 ? "Any" : helps === 1 ? "Only one" : "None"} of these is enough for{" "}
              {goal ? "your goal" : room ? `${formatRateCompact(room)} requests a second` : name}
              {helps === 0 && " by itself"}
            </Popover.Title>
            {choices && <ChoiceList choices={choices} onDone={() => setFound(null)} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
