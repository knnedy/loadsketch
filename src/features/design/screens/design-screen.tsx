"use client";

import { useSyncExternalStore } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import type { DesignId } from "../designs";
import { CleanLayout } from "../layouts/clean";
import { ColourLayout } from "../layouts/colour";
import { IconsLayout } from "../layouts/icons";
import { MeterLayout } from "../layouts/meter";
import { SidebarLayout } from "../layouts/sidebar";
import { EditorContext, useEditor } from "../use-editor";

const layouts = {
  clean: CleanLayout,
  meter: MeterLayout,
  icons: IconsLayout,
  sidebar: SidebarLayout,
  colour: ColourLayout,
};

const NARROW = "(max-width: 639px)";
const watch = (onChange: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

function Editor({ id, tall }: { id: DesignId; tall: boolean }) {
  const editor = useEditor(id, tall);
  const Layout = layouts[id];
  return (
    <ReactFlowProvider>
      <EditorContext value={editor}>
        <Layout />
      </EditorContext>
    </ReactFlowProvider>
  );
}

export function DesignScreen({ id }: { id: DesignId }) {
  // Null on the server, which can't know how wide the screen is.
  const tall = useSyncExternalStore(
    watch,
    () => matchMedia(NARROW).matches,
    () => null,
  );
  return (
    <main
      data-design={id}
      className="design h-[calc(100dvh-2.75rem)] overflow-hidden">
      {tall !== null && <Editor key={`${id}-${tall}`} id={id} tall={tall} />}
    </main>
  );
}
