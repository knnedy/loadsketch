"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useReactFlow } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { isTyping } from "./use-shortcuts";

// The browser's own copy, cut and paste, so it needs no permission and works
// from one tab to another.
export function useClipboard() {
  const { copy, cut, paste } = useDiagram();
  const { screenToFlowPosition } = useReactFlow();
  const topology = useTopologyStoreApi();
  // Where the mouse is, while it is over the canvas.
  const pointer = useRef<{ x: number; y: number } | null>(null);

  const onEvent = useEffectEvent((event: ClipboardEvent) => {
    if (topology.getState().activePanel || isTyping(event.target)) return;
    if (event.type === "paste") {
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      event.preventDefault();
      return paste(text, pointer.current ? screenToFlowPosition(pointer.current) : undefined);
    }
    // Words someone selected on the page are what they want to copy.
    if (getSelection()?.toString()) return;
    const done = event.type === "cut" ? cut(event.clipboardData) : copy(event.clipboardData);
    if (done) event.preventDefault();
  });

  useEffect(() => {
    const listen = (event: ClipboardEvent) => onEvent(event);
    const follow = ({ pointerType, target, clientX: x, clientY: y }: PointerEvent) => {
      const over = pointerType === "mouse" && target instanceof Element && target.closest(".react-flow");
      pointer.current = over ? { x, y } : null;
    };
    const events = ["copy", "cut", "paste"] as const;
    for (const name of events) document.addEventListener(name, listen);
    addEventListener("pointermove", follow, { passive: true });
    return () => {
      for (const name of events) document.removeEventListener(name, listen);
      removeEventListener("pointermove", follow);
    };
  }, []);
}
