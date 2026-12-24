"use client";

import { Dialog } from "@base-ui/react/dialog";
import { backdrop, dialog } from "@/components/dialog";
import { Keys } from "@/components/menu";
import { Scroll } from "@/components/scroll";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { shortcuts } from "@/lib/shortcuts";

export function Shortcuts() {
  const open = useTopologyStore((s) => s.activePanel === "shortcuts");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && closePanel()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={`${dialog} top-[14dvh] flex max-w-sm flex-col`}>
          <Scroll className="flex-1"><div className="p-5">
          <Dialog.Title className="text-base font-semibold">Keyboard shortcuts</Dialog.Title>
          {shortcuts.map(([title, items]) => (
            <section key={title} className="mt-4">
              <h3 className="text-xs text-muted-foreground">{title}</h3>
              <dl className="mt-1.5 space-y-1.5">
                {items.map(([label, keys]) => (
                  <div key={label} className="flex justify-between">
                    <dt>{label}</dt>
                    <dd><Keys keys={keys} /></dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          </div></Scroll>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
