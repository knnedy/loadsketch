"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, Copy, Download, FileJson, LoaderCircle, X } from "lucide-react";
import { useTheme } from "next-themes";
import { Choice, primary, secondary, Toggle } from "@/components/controls";
import { backdrop, dialog } from "@/components/dialog";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import { downloadBlob } from "@/lib/download";
import { clock } from "@/lib/simulation/recording";
import { isNote } from "@/lib/topology/kinds";
import type { DiagramFiles } from "../hooks/use-diagram-files";

const COPIED_MS = 2000;
const FAILED = "The image couldn't be made. Try again once every logo has loaded.";

const sizes = [
  { value: "1", label: "Small" },
  { value: "2", label: "Medium" },
  { value: "3", label: "Large" },
] as const;
type Size = (typeof sizes)[number]["value"];

interface Preview {
  url: string;
  width: number;
  height: number;
}

function Exporter({ files }: { files: DiagramFiles }) {
  const { resolvedTheme } = useTheme();
  const [theme, setTheme] = useState<"light" | "dark">(resolvedTheme === "dark" ? "dark" : "light");
  const [background, setBackground] = useState(true);
  const [notes, setNotes] = useState(true);
  const [size, setSize] = useState<Size>("2");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drawing, setDrawing] = useState(true);
  const [busy, setBusy] = useState<"download" | "copy" | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A picture of notes alone can't leave them out.
  const optional = useTopologyStore((s) => s.nodes.some(isNote) && !s.nodes.every(isNote));
  const running = useTopologyStore((s) => s.running);
  const second = useRun((s) => s.second);
  const { makeImage, saveFile } = files;

  const dark = theme === "dark";
  const options = { dark, background, notes, size: Number(size) };

  useEffect(() => {
    let current = true;
    let url = "";
    makeImage({ dark, background, notes, size: Number(size) }, true)
      .then(({ blob, width, height }) => {
        if (!current) return;
        url = URL.createObjectURL(blob);
        setPreview({ url, width, height });
        setError(null);
      })
      .catch(() => current && setError(FAILED))
      .finally(() => current && setDrawing(false));
    return () => {
      current = false;
      setDrawing(true);
      // The next picture takes its place first.
      if (url) setTimeout(() => URL.revokeObjectURL(url), 10_000);
    };
  }, [makeImage, dark, background, notes, size]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function during(what: "download" | "copy", work: () => Promise<void>, failed: string) {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch {
      setError(failed);
    } finally {
      setBusy(null);
    }
  }
  const download = () =>
    during(
      "download",
      async () => downloadBlob((await makeImage(options)).blob, files.nameOf("png")),
      FAILED,
    );
  const copy = () =>
    during(
      "copy",
      async () => {
        // Safari only allows this right after the click, so it gets a promise.
        const image = makeImage(options).then(({ blob }) => blob);
        await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
        setCopied(true);
      },
      "The browser didn't allow copying. Download the image instead.",
    );

  const spin = <LoaderCircle className="animate-spin motion-reduce:animate-none" />;
  return (
    <div className="flex min-h-0 flex-1 max-md:flex-col max-md:overflow-y-auto max-md:[scrollbar-width:none]">
      <div className="relative min-h-0 min-w-0 flex-1 border-b bg-(--well) max-md:h-60 max-md:flex-none md:border-r md:border-b-0">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- made here, just now
          <img
            src={preview.url}
            alt="Preview of the image"
            data-clear={background ? undefined : theme}
            className="see-through absolute inset-0 m-auto max-h-[calc(100%-40px)] max-w-[calc(100%-40px)] rounded-lg border"
          />
        )}
        {drawing && (
          <span role="status" className="panel absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center whitespace-nowrap gap-2 px-3 py-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
            {spin}
            Drawing the preview
          </span>
        )}
      </div>
      <div className="flex shrink-0 flex-col md:w-72 md:overflow-y-auto md:[scrollbar-width:none]">
        <div className="space-y-5 p-5">
          <Choice
            label="Theme of the image"
            value={theme}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={setTheme}
          />
          <Toggle label="Background" hint={background ? "Without it, the image is see-through." : `See-through. Goes best on a ${theme} page.`} on={background} onChange={setBackground} />
          {optional && <Toggle label="Notes" hint="What you wrote beside the design." on={notes} onChange={setNotes} />}
          <div>
            <p className="mb-2 font-medium">Size</p>
            <Choice label="Size" value={size} options={[...sizes]} onChange={setSize} />
            <p className="mt-2 text-xs leading-4.5 text-muted-foreground">
              {preview ? `${preview.width.toLocaleString("en")} × ${preview.height.toLocaleString("en")} pixels` : "\u00a0"}
            </p>
          </div>
          {running && (
            <p className="text-xs leading-4.5 text-muted-foreground">
              Shows the run at {clock(second)}. Close this and move the player for another moment.
            </p>
          )}
        </div>
        <div className="mt-auto space-y-2 px-5 pb-5">
          {error && (
            <p role="alert" className="pb-1 text-xs leading-4.5 text-(--hot)">
              {error}
            </p>
          )}
          <button type="button" disabled={!!busy} onClick={() => void download()} className={`${primary} w-full disabled:opacity-60`}>
            {busy === "download" ? spin : <Download />}
            Download PNG
          </button>
          {typeof ClipboardItem !== "undefined" && (
            <button type="button" disabled={!!busy} onClick={() => void copy()} className={`${secondary} w-full disabled:opacity-60`}>
              {busy === "copy" ? spin : copied ? <Check /> : <Copy />}
              <span aria-live="polite">{copied ? "Copied" : "Copy image"}</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={saveFile}
          className="flex shrink-0 items-start gap-3 border-t px-5 py-3.5 text-left hover:bg-(--hover) focus-visible:-outline-offset-2!">
          <FileJson className="mt-px size-4 shrink-0 text-muted-foreground" />
          <span>
            <span className="block leading-4.5 font-medium">Save as a file</span>
            <span className="block text-xs leading-4.5 text-muted-foreground">To open and change here again.</span>
          </span>
        </button>
      </div>
    </div>
  );
}

export function ExportDialog({ files }: { files: DiagramFiles }) {
  const open = useTopologyStore((s) => s.activePanel === "export");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && closePanel()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={`${dialog} top-[8dvh] flex max-h-[84dvh]! max-w-5xl flex-col md:min-h-140`}>
          <header className="flex h-14 shrink-0 items-center justify-between border-b pr-2.5 pl-5">
            <Dialog.Title className="text-[15px] font-semibold">Export</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              title="Close (Esc)"
              className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
              <X className="size-4" />
            </Dialog.Close>
          </header>
          <Exporter files={files} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
