"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { popup } from "@/components/menu";
import type { Run } from "@/lib/simulation/recording";
import { useRun, useRunApi } from "../run-provider";
import { useFix } from "../use-fix";
import { ChoiceList, type Choice } from "./choice-list";

// Finds what makes a component keep up. When there is more than one way, it opens
// a list of them, with what isn't enough and why.
export function FixButton({ id, watch, className }: { id: string; watch?: string; className: string }) {
  const fix = useFix();
  const store = useRunApi();
  const run = useRun((s) => s.run);
  const busy = useRun((s) => s.fixing !== null);
  const name = useRun((s) => s.names.get(id) ?? "");
  // They are about this run only.
  const [found, setFound] = useState<{ choices: Choice[]; run: Run } | null>(null);
  const choices = found?.run === run ? found.choices : null;
  const find = async () => {
    const choices = await fix(id, watch);
    if (choices) setFound({ choices, run: store.getState().run });
  };
  const helps = choices?.filter((choice) => choice.run).length ?? 0;
  return (
    <Popover.Root open={choices !== null} onOpenChange={(open) => (open ? void find() : setFound(null))}>
      <Popover.Trigger disabled={busy} className={`${className} disabled:opacity-60`}>
        {busy ? "Finding the right size" : "Find the right size"}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={14} collisionPadding={12} className="z-50 outline-none">
          <Popover.Popup className={`${popup} w-80 max-w-[calc(100vw-24px)]`}>
            <Popover.Title className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">
              {helps > 1
                ? `Any of these is enough for ${name}`
                : helps === 1
                  ? `Only one of these is enough for ${name}`
                  : `None of these is enough for ${name} by itself`}
            </Popover.Title>
            {choices && <ChoiceList choices={choices} onDone={() => setFound(null)} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
