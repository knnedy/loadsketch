"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { Picture, Problem, Window } from "@/components/window";
import { useTopologyStore, useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import { useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { packDesign } from "@/lib/design-link";
import { prepareSave } from "@/lib/topology/io";
import { LinkField, NOT_COPIED, useCopyLink } from "./link-field";
import { useDesignPicture } from "./use-design-picture";

// As long as one message can be in the chat apps that allow the least.
const LONG = 2000;

function Share({ name, onClose }: { name: string; onClose: () => void }) {
  const picture = useDesignPicture();
  const first = useRef<HTMLButtonElement>(null);
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { copied, write } = useCopyLink();
  const empty = !picture;

  useEffect(() => {
    if (empty) return;
    const { nodes, edges } = topology.getState();
    const prepared = prepareSave(nodes, edges);
    const packed = prepared.ok
      ? packDesign({ ...prepared.topology, name, run: settingsOf(run.getState()) })
      : Promise.reject(new Error(prepared.message));
    packed.then(
      (text) => setLink(`${location.origin}/share#${text}`),
      (problem: Error) => setError(problem.message),
    );
  }, [empty, name, run, topology]);

  const copy = () => {
    if (!link) return;
    setError(null);
    write(link).catch(() => setError(NOT_COPIED));
  };

  return (
    <Window title="Share" first={first} onClose={onClose}>
      {/* On a low screen the picture gives way, never the buttons. */}
      <Picture preview={picture} className="h-52 shrink-[999]! border-b" />
      <div className="min-h-0 overflow-y-auto [scrollbar-width:none]">
        <div className="p-5">
          <p className="text-sm leading-5 font-medium">
            {empty ? "There is nothing to share yet" : "Anyone with this link can open the design"}
          </p>
          <p className="mt-1 leading-5 text-pretty text-muted-foreground">
            {empty
              ? "Add a component first, then come back for the link."
              : "They can look at it, run it and make a copy. The whole design is in the link, so nothing is stored on a server."}
          </p>
          {!empty && (
            <>
              <LinkField link={link ?? ""} />
              {link && link.length > LONG && (
                <p className="mt-2 leading-5 text-pretty text-muted-foreground">
                  It is {link.length.toLocaleString("en")} characters long, and some chat apps stop at {LONG.toLocaleString("en")}.
                  Send it by email, or export the design as a file.
                </p>
              )}
              <button ref={first} type="button" onClick={copy} aria-disabled={!link} className={`${primary} mt-3 h-10! w-full`}>
                {copied ? <Check /> : <Copy />}
                <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
              </button>
            </>
          )}
          {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        </div>
        <div className="border-t p-5">
          <p className="leading-5 text-pretty text-muted-foreground">
            {empty ? "With" : "What you change later isn’t in it, and you can’t take it back. With"} an account you get a short link
            that follows your changes and stops when you say so.
          </p>
          <div className="mt-3 flex gap-2">
            <Link href="/sign-up?redirect=%2Fdesign" className={`${secondary} flex-1 whitespace-nowrap`}>Create an account</Link>
            <Link href="/sign-in?redirect=%2Fdesign" className={`${secondary} flex-1`}>Sign in</Link>
          </div>
        </div>
      </div>
    </Window>
  );
}

// Sharing for someone without an account: the design travels in the link.
export function LinkShare({ name }: { name: string }) {
  const open = useTopologyStore((s) => s.activePanel === "share");
  const closePanel = useTopologyStore((s) => s.closePanel);
  return open ? <Share name={name} onClose={closePanel} /> : null;
}
