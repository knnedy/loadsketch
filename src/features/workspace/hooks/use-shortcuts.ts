"use client";

import { useEffect, useEffectEvent } from "react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";

export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && !["range", "radio", "checkbox"].includes(target.type)));

// Arrows move a card that has the focus, and choose in a menu or a slider.
const ownArrows = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("input, [role^=menu], .react-flow__node, .react-flow__nodesselection");

// The keys listed in `src/lib/shortcuts.ts`.
export function useShortcuts() {
  const diagram = useDiagram();
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const { library, openLibrary, activePanel, openPanel } = topology.getState();
    // A dialog has its own keys.
    if (activePanel) return;
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const does = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (command && key === "k") {
      does(() => openLibrary(library ? null : { tab: "components" }));
      return;
    }
    if (isTyping(event.target)) return;
    if (command) {
      if (key === "z") does(event.shiftKey ? diagram.redo : diagram.undo);
      else if (key === "d") does(diagram.duplicate);
      else if (key === "g") does(diagram.addGroup);
      else if (key === "enter") does(diagram.toggleRun);
      else if (key === "0") does(diagram.showAll);
      else if (key === "a") does(diagram.selectAll);
      else if (key === "\\") does(diagram.toggleFocus);
      return;
    }
    // Space already presses these.
    const button = event.target instanceof Element && !!event.target.closest("button, input, [role=switch]");
    if (key === "escape") {
      if (library) openLibrary(null);
      else diagram.select([]);
    } else if (key === "delete" || key === "backspace") {
      does(diagram.remove);
    } else if (key === "/") {
      does(() => openPanel("search"));
    } else if (key === "+" || key === "=") {
      does(diagram.zoomIn);
    } else if (key === "-" || key === "_") {
      does(diagram.zoomOut);
    // By its place, because Shift makes it a different sign on each keyboard.
    } else if (event.shiftKey && event.code === "Digit1") {
      does(diagram.showAll);
    } else if (event.shiftKey && event.code === "Digit2") {
      does(diagram.showChosen);
    } else if (key === "?") {
      does(() => openPanel("shortcuts"));
    } else if ((key === "arrowleft" || key === "arrowright") && topology.getState().running && !ownArrows(event.target)) {
      const { second, seek } = run.getState();
      does(() => seek(second + (key === "arrowleft" ? -1 : 1)));
    } else if (key === " " && !button && topology.getState().running) {
      does(run.getState().toggle);
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);
}
