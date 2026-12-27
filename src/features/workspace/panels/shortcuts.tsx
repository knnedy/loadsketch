"use client";

import { isMac } from "@/components/menu";
import { Scroll } from "@/components/scroll";
import { Window } from "@/components/window";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { formatKey, shortcuts } from "@/lib/shortcuts";

const [build, run, look, select] = shortcuts;
const columns = [[build, run], [look, select]];

// Drag is something to do and not a key, so it isn't drawn as one.
function Caps({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {keys.map((key) =>
        key === "Drag" ? (
          <span key={key} className="pl-0.5 text-muted-foreground">drag</span>
        ) : (
          <kbd key={key} className="grid h-6 min-w-6 place-items-center rounded-md border border-b-2 bg-(--raised) px-1.5 font-sans text-xs font-medium">
            {formatKey(key, isMac())}
          </kbd>
        ),
      )}
    </span>
  );
}

export function Shortcuts() {
  const open = useTopologyStore((s) => s.activePanel === "shortcuts");
  const closePanel = useTopologyStore((s) => s.closePanel);
  if (!open) return null;
  return (
    <Window title="Keyboard shortcuts" size="medium" onClose={closePanel}>
      <Scroll className="flex-1">
        <div className="grid gap-x-12 gap-y-6 p-5 pb-6 sm:grid-cols-2">
          {columns.map((sections) => (
            <div key={sections[0][0]} className="space-y-6">
              {sections.map(([title, items]) => (
                <section key={title}>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <dl className="mt-1.5">
                    {items.map(([label, keys]) => (
                      <div key={label} className="flex min-h-9 items-center justify-between gap-4">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd><Caps keys={keys} /></dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          ))}
        </div>
      </Scroll>
    </Window>
  );
}
