import "./canvas-loading.css";
import { LoaderCircle, Waypoints } from "lucide-react";
import { dots } from "./diagram-preview";

// The frame of a diagram, before the diagram itself is there.
export function CanvasLoading({ name }: { name?: string }) {
  return (
    <div className="flex h-dvh flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 border-b px-3.5">
        <span className="grid size-9 place-items-center text-primary">
          <Waypoints className="size-5" />
        </span>
        {name && <span className="truncate text-sm font-semibold">{name}</span>}
      </div>
      <div className={`grid flex-1 place-items-center ${dots}`}>
        <p role="status" className="loading-late panel flex h-10 items-center gap-2 px-4 text-[13px] font-medium">
          <LoaderCircle className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          Opening the diagram
        </p>
      </div>
    </div>
  );
}
