"use client";

import { useState } from "react";

export function ShareButton({ text }: { text: string }) {
  const [msg, setMsg] = useState("");
  const share = async () => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setMsg("Copied to clipboard");
    } catch {
      setMsg("Could not share. Copy the text below.");
    }
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={share}
        className="rounded-lg bg-[var(--accent)] px-6 py-3 text-lg font-bold text-[var(--on-accent)]"
      >
        Share
      </button>
      <p role="status" className="min-h-5 text-sm text-[var(--muted)]">
        {msg}
      </p>
      {msg.startsWith("Could not") && (
        <pre className="text-sm whitespace-pre-wrap">{text}</pre>
      )}
    </div>
  );
}
