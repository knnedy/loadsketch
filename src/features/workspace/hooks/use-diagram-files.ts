"use client";

import { useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { downloadText, downloadUrl } from "@/lib/download";
import { renderCanvasToPng } from "@/lib/export-image";
import { parseTopology, serializeTopology } from "@/lib/topology/io";

// Past this many cards, drawing each in full takes the browser too long.
const MANY = 60;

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
    const { nodes } = store.getState();
    store.setState({ drawAll: nodes.length > MANY ? "simple" : "full" });
    try {
      await drawn();
      const image = await renderCanvasToPng(getNodesBounds(getNodes()));
      downloadUrl(image, "faultscape-diagram.png");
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
