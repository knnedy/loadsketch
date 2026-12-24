"use client";

import { useReactFlow } from "@xyflow/react";
import { FIT_VIEW_ANIMATED } from "@/lib/fit-view";
import { renderCanvasToPng } from "@/lib/export-image";
import { downloadText, downloadUrl } from "@/lib/download";
import {
  useTopologyStore,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { useSimulationStoreApi } from "@/features/run/store/simulation-provider";
import { runSettingsOf } from "@/features/run/store/simulation-store";
import { parseTopology, serializeTopology } from "@/lib/topology/io";

export function useDiagramFiles() {
  const { getNodes, getNodesBounds, fitView } = useReactFlow();
  const storeApi = useTopologyStoreApi();
  const simulation = useSimulationStoreApi();
  const replaceTopology = useTopologyStore((s) => s.replaceTopology);

  async function exportPng() {
    const nodes = getNodes();
    if (nodes.length === 0) return;
    try {
      const dataUrl = await renderCanvasToPng(getNodesBounds(nodes));
      downloadUrl(dataUrl, "faultscape-diagram.png");
    } catch (error) {
      console.error("PNG export failed", error);
    }
  }

  function exportJson() {
    const { nodes, edges } = storeApi.getState();
    if (nodes.length === 0) return;
    downloadText(
      serializeTopology(nodes, edges, runSettingsOf(simulation.getState())),
      "faultscape-diagram.json",
      "application/json",
    );
  }

  async function importFile(file: File) {
    try {
      const { nodes, edges, run } = parseTopology(await file.text());
      simulation.getState().loadSettings(run);
      replaceTopology(nodes, edges);
      requestAnimationFrame(() =>
        fitView(FIT_VIEW_ANIMATED),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Couldn't import that file.",
      );
    }
  }

  function openImportPicker() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void importFile(file);
    };
    input.click();
  }

  return { exportPng, exportJson, openImportPicker };
}
