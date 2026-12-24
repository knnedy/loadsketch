"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Waypoints } from "lucide-react";
import { ShareButton } from "../components/share-button";
import { PlusCanvas } from "./canvas";
import { Inspector } from "./inspector";
import { Results } from "./results";
import { RunPanel } from "./run-panel";
import { Toolbar } from "./toolbar";
import { PlusContext, usePlus } from "./use-plus";

const NARROW = "(max-width: 639px)";
const watch = (onChange: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && target.type !== "range";

function Workspace({ tall }: { tall: boolean }) {
  const plus = usePlus(tall);
  const [adding, setAdding] = useState(false);
  const { selected } = plus;

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (command && key === "k") {
      event.preventDefault();
      setAdding(!adding);
      return;
    }
    if (adding || isTyping(event.target)) return;
    if (command && key === "z") {
      event.preventDefault();
      if (event.shiftKey) plus.redo();
      else plus.undo();
    } else if (key === "escape") {
      plus.select(null);
    } else if (key === " " && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      plus.toggle();
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);

  return (
    <ReactFlowProvider>
      <PlusContext value={plus}>
        <div className="relative h-full overflow-hidden">
          <PlusCanvas top={tall ? 190 : 96} bottom={188} />
          <div className="pointer-events-none absolute inset-x-4 top-4 flex justify-between *:pointer-events-auto max-sm:inset-x-3 max-sm:top-3">
            <div className="panel flex h-12 items-center gap-2.5 pr-4 pl-3">
              <Waypoints className="size-4.5 text-primary" />
              <span className="flex min-w-0 items-center gap-1.5 text-sm">
                <span className="text-muted-foreground max-sm:hidden">
                  Projects /
                </span>
                <span className="truncate font-semibold">Online shop</span>
              </span>
            </div>
            <div className="panel flex h-12 items-center p-1.5">
              <ShareButton />
            </div>
          </div>
          <div className="absolute top-4 left-1/2 z-20 -translate-x-1/2 max-lg:top-18 max-lg:right-4 max-lg:left-auto max-lg:translate-x-0 max-sm:right-3">
            <Toolbar adding={adding} setAdding={setAdding} />
          </div>
          <div className="absolute top-19 left-4 z-10 max-sm:top-32 max-sm:right-3 max-sm:left-3">
            <Results />
          </div>
          {selected && (
            <aside
              key={selected.id}
              aria-label={`${selected.data.label} settings`}
              className="panel enter absolute top-19 right-4 bottom-46 z-20 flex h-fit max-h-[calc(100%-17rem)] w-76 flex-col max-sm:inset-x-3 max-sm:top-auto max-sm:bottom-3 max-sm:max-h-[70%] max-sm:w-auto">
              <Inspector node={selected} />
            </aside>
          )}
          <div className="absolute bottom-4 left-1/2 w-[min(1120px,calc(100%-2rem))] -translate-x-1/2 max-sm:bottom-3 max-sm:w-[calc(100%-1.5rem)]">
            <RunPanel />
          </div>
        </div>
      </PlusContext>
    </ReactFlowProvider>
  );
}

export function PlusScreen() {
  // Null on the server, which can't know how wide the screen is.
  const tall = useSyncExternalStore(
    watch,
    () => matchMedia(NARROW).matches,
    () => null,
  );
  return (
    <main
      className="design h-[calc(100dvh-2rem)] overflow-hidden">
      {tall !== null && <Workspace key={`${tall}`} tall={tall} />}
    </main>
  );
}
