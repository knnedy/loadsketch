"use client";

import { useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { downloadBlob, downloadText } from "@/lib/download";
import { imageScale, renderCanvasToPng } from "@/lib/export-image";
import { parseTopology, serializeTopology } from "@/lib/topology/io";

// Drawn smaller than this, the text on a card can't be read.
const READABLE = 0.75;

// Two frames: one to draw what just appeared, one to measure it.
const drawn = () =>
  new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );

export type DiagramFiles = ReturnType<typeof useDiagramFiles>;

export function useDiagramFiles(onError: (message: string) => void) {
  const { getNodes, getNodesBounds } = useReactFlow();
  const store = useTopologyStoreApi();
  const run = useRunApi();
  const { replace } = useDiagram();

  const [saving, setSaving] = useState(false);

  async function saveImage() {
    setSaving(true);
    const scale = imageScale(getNodesBounds(getNodes()));
    store.setState({ drawAll: scale < READABLE ? "simple" : "full" });
    try {
      await drawn();
      const image = await renderCanvasToPng(getNodesBounds(getNodes()));
      downloadBlob(image, "faultscape-diagram.png");
    } catch {
      onError("The image couldn't be made. Try again once every logo has loaded.");
    } finally {
      store.setState({ drawAll: null });
      setSaving(false);
    }
  }

  function saveFile() {
    const { nodes, edges } = store.getState();
    const text = serializeTopology(nodes, edges, settingsOf(run.getState()));
    downloadText(text, "faultscape-diagram.json", "application/json");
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

  return { saving, saveImage, saveFile, openFile };
}
