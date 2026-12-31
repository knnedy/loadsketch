"use client";

import { useEffect } from "react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";

const READ_MS = 6000;

// Says why something didn't happen, above the tools, and goes away by itself.
export function Message() {
  const message = useTopologyStore((s) => s.message);
  const say = useTopologyStore((s) => s.say);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => say(null), READ_MS);
    return () => clearTimeout(timer);
  }, [message, say]);
  return (
    <div role="alert" className="pointer-events-none absolute inset-x-4 bottom-[calc(var(--player,3.75rem)+2rem)] z-30 flex justify-center">
      {message && (
        <p className="panel pop max-w-96 px-4 py-2.5 text-center text-sm leading-5 text-pretty">
          {message.text}
        </p>
      )}
    </div>
  );
}
