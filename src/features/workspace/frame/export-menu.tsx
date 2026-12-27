"use client";

import { Menu } from "@base-ui/react/menu";
import { Download, FileJson, ImageDown } from "lucide-react";
import { secondary } from "@/components/controls";
import { Item, popup } from "@/components/menu";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { DiagramFiles } from "../hooks/use-diagram-files";

export function ExportMenu({ files }: { files: DiagramFiles }) {
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Export"
        disabled={empty}
        className={`${secondary} disabled:opacity-40 data-popup-open:bg-(--hover) max-sm:hidden`}>
        <Download className="size-3.5!" />
        <span className="max-lg:hidden">Export</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} className="z-50 outline-none">
          <Menu.Popup className={popup}>
            <Item icon={<ImageDown />} onSelect={files.saveImage}>Image (PNG)</Item>
            <Item icon={<FileJson />} onSelect={files.saveFile}>File to open here again (JSON)</Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
