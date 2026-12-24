"use client";

import { componentCatalog } from "@/lib/catalog/components";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

const client = componentCatalog.find((item) => item.id === "client")!;

export function EmptyCanvas() {
  const { addComponent } = useDiagram();
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const readOnly = useTopologyStore((s) => s.readOnly);
  if (readOnly) {
    return (
      <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
        This diagram is empty.
      </p>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <div className="pointer-events-auto max-w-80 text-center">
        <h2 className="text-lg font-semibold">Start with some traffic</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Add the people using your system, then what answers them. The run
          starts as soon as there is something to run.
        </p>
        <div className="mt-5 flex justify-center gap-2 text-[13px] font-medium">
          <button
            type="button"
            onClick={() => addComponent(client)}
            className="press h-9 rounded-lg bg-primary px-3.5 text-primary-foreground hover:opacity-90">
            Add clients
          </button>
          <button
            type="button"
            onClick={() => openLibrary({ tab: "templates" })}
            className="press h-9 rounded-lg border bg-card px-3.5 hover:bg-(--hover)">
            Use a template
          </button>
        </div>
      </div>
    </div>
  );
}
