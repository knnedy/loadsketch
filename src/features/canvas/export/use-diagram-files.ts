"use client";

import { useCallback, useRef } from "react";
import { useReactFlow } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { downloadText } from "@/lib/download";
import { imageSize, renderCanvasToPng, type ImageLook } from "@/lib/export-image";
import { parseTopology, serializeTopology } from "@/lib/topology/io";

// Drawn smaller than this, the text on a card can't be read.
const READABLE = 0.75;

// Two frames: one to draw what just appeared, one to measure it.
const drawn = () =>
  new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );

// The preview is never drawn larger than it is shown.
const PREVIEW_SIDE = 1400;

// "Order pipeline" becomes "order-pipeline".
const fileName = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "diagram";

export interface ImageOptions extends ImageLook {
  // Times the size on the canvas.
  size: number;
}

export type DiagramFiles = ReturnType<typeof useDiagramFiles>;

export function useDiagramFiles(name: string, onError: (message: string) => void) {
  const { getNodes, getNodesBounds } = useReactFlow();
  const store = useTopologyStoreApi();
  const run = useRunApi();
  const { replace, select } = useDiagram();
  // One picture at a time, since each changes how the canvas is drawn.
  const last = useRef<Promise<unknown>>(Promise.resolve());

  const makeImage = useCallback(
    ({ size, ...look }: ImageOptions, preview = false) => {
      const boundsOf = () =>
        getNodesBounds(getNodes().filter((node) => look.notes || node.type !== "note"));
      const draw = async () => {
        const { scale } = imageSize(boundsOf(), size);
        store.setState({ drawAll: scale < READABLE ? "simple" : "full" });
        try {
          await drawn();
          const bounds = boundsOf();
          const { width, height } = imageSize(bounds, size);
          const fit = preview ? Math.min(1, PREVIEW_SIDE / Math.max(width, height)) : 1;
          const blob = await renderCanvasToPng(bounds, scale * fit, look);
          return { blob, width, height };
        } finally {
          store.setState({ drawAll: null });
        }
      };
      const next = last.current.then(draw, draw);
      last.current = next;
      return next;
    },
    [getNodes, getNodesBounds, store],
  );

  const nameOf = (type: string) => `${fileName(name)}.${type}`;

  // The picture is of one moment, without what is selected.
  function openExport() {
    select([]);
    if (store.getState().running && run.getState().playing) run.getState().toggle();
    store.getState().openPanel("export");
  }

  function saveFile() {
    const { nodes, edges } = store.getState();
    const text = serializeTopology(nodes, edges, settingsOf(run.getState()));
    downloadText(text, nameOf("json"), "application/json");
  }

  async function read(file: File) {
    try {
      const { nodes, edges, run: settings } = parseTopology(await file.text());
      run.getState().loadSettings(settings);
      replace(nodes, edges);
    } catch (error) {
      onError(
        error instanceof Error ? error.message : "That file couldn't be opened.",
      );
    }
  }

  function openFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void read(file);
    };
    input.click();
  }

  return { makeImage, nameOf, openExport, saveFile, openFile };
}
