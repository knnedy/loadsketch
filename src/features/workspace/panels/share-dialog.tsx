"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Link2, LoaderCircle } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { Picture, Problem, Window } from "@/components/window";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import {
  disableSharing,
  enableSharing,
  regenerateShareLink,
  type ShareActionError,
} from "../actions/share-actions";
import { useDesignPicture } from "./use-design-picture";

const COPIED_MS = 2000;

const PROBLEMS: Record<ShareActionError, string> = {
  unauthorized: "You were signed out. Sign in again in another tab, then try again.",
  not_found: "This project no longer exists.",
  invalid: "Something went wrong. Reload the page and try again.",
};
const OFFLINE = "Couldn't reach the server. Check your connection and try again.";

const linkOf = (token: string) => `${window.location.origin}/share/${token}`;

type Asking = "change" | "stop";
const QUESTIONS: Record<Asking, { text: string; yes: string }> = {
  change: { text: "You get a new link, and the old one stops working for everyone who has it.", yes: "Change it" },
  stop: { text: "The link stops working for everyone who has it. Copies they made stay theirs.", yes: "Stop sharing" },
};

function Share({
  projectId,
  token,
  onToken,
  onClose,
}: {
  projectId: string;
  token: string | null;
  onToken: (token: string | null) => void;
  onClose: () => void;
}) {
  const picture = useDesignPicture();
  const first = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const attempt = (
    action: () => Promise<{ ok: true; token?: string } | { ok: false; error: ShareActionError }>,
    then?: (token: string) => Promise<void>,
  ) =>
    startTransition(async () => {
      setError(null);
      const result = await action().catch(() => null);
      setAsking(null);
      if (!result?.ok) return setError(result ? PROBLEMS[result.error] : OFFLINE);
      onToken(result.token ?? null);
      if (result.token) await then?.(result.token);
    });

  const write = async (made: string) => {
    await navigator.clipboard.writeText(linkOf(made));
    setCopied(true);
  };
  // Not allowed this long after the click in every browser. The button is there.
  const create = () => attempt(() => enableSharing(projectId), (made) => write(made).catch(() => {}));
  const copy = () => {
    setError(null);
    write(token!).catch(() => setError("The browser didn't allow copying. Select the link and copy it."));
  };

  return (
    <Window title="Share" first={first} onClose={onClose}>
      <div className="min-h-0 overflow-y-auto [scrollbar-width:none]">
        <Picture preview={picture} className="h-52 border-b" />
        <div className="p-5">
          <p className="flex items-center gap-2 text-sm leading-5 font-medium">
            <span aria-hidden className={`size-2 rounded-full ${token ? "bg-(--ok)" : "bg-(--line)"}`} />
            {token ? "Anyone with the link can see this" : "Only you can see this"}
          </p>
          <p className="mt-1 leading-5 text-pretty text-muted-foreground">
            {token
              ? "They see your latest changes, and can run it or make a copy. They can't change yours."
              : "With a link, anyone can look at it, run it and make a copy, without an account. They can't change yours."}
          </p>
          {token && (
            <div className="mt-4 flex items-center rounded-lg border border-(--field) bg-(--well)">
              <input
                readOnly
                value={linkOf(token)}
                aria-label="Share link"
                onFocus={(event) => event.currentTarget.select()}
                className="h-10 min-w-0 flex-1 truncate rounded-lg bg-transparent px-3"
              />
              <a
                href={linkOf(token)}
                target="_blank"
                rel="noreferrer"
                className="press mr-1 flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground">
                Open
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          )}
          <button
            ref={first}
            type="button"
            disabled={pending}
            onClick={token ? copy : create}
            className={`${primary} mt-3 h-10! w-full disabled:opacity-60`}>
            {pending && !token ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : copied ? <Check /> : token ? <Copy /> : <Link2 />}
            <span aria-live="polite">{copied ? "Link copied" : token ? "Copy link" : "Create a link and copy it"}</span>
          </button>
          {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        </div>
        {token && (
          <div className="border-t px-5 py-3">
            {asking ? (
              <div role="group" aria-label={QUESTIONS[asking].yes}>
                <p className="leading-5 text-pretty">{QUESTIONS[asking].text}</p>
                <div className="mt-3 flex gap-2">
                  <button autoFocus type="button" onClick={() => setAsking(null)} className={`${secondary} flex-1`}>
                    Keep the link
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => attempt(() => (asking === "change" ? regenerateShareLink : disableSharing)(projectId))}
                    className={`${secondary} flex-1 text-(--hot) disabled:opacity-60`}>
                    {QUESTIONS[asking].yes}
                  </button>
                </div>
              </div>
            ) : (
              <div className="-mx-2 flex justify-between font-medium text-muted-foreground">
                <button type="button" onClick={() => setAsking("change")} className="press h-8 rounded-md px-2 hover:bg-(--hover) hover:text-foreground">
                  Change the link
                </button>
                <button type="button" onClick={() => setAsking("stop")} className="press h-8 rounded-md px-2 hover:bg-(--hover) hover:text-(--hot)">
                  Stop sharing
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Window>
  );
}

export function ShareDialog({ projectId, initialToken }: { projectId: string; initialToken: string | null }) {
  const open = useTopologyStore((s) => s.activePanel === "share");
  const closePanel = useTopologyStore((s) => s.closePanel);
  const [token, setToken] = useState(initialToken);
  return open ? <Share projectId={projectId} token={token} onToken={setToken} onClose={closePanel} /> : null;
}
