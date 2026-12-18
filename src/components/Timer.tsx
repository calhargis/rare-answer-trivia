"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts down `seconds` while the tab is visible; pauses when it is hidden,
 * so leaving the tab to search does not help. Calls onExpire once.
 * Give it a new `key` for each prompt to restart it.
 */
export function Timer({
  seconds,
  onExpire,
  paused = false,
}: {
  seconds: number;
  onExpire: () => void;
  paused?: boolean;
}) {
  const [left, setLeft] = useState(seconds * 1000);
  const fired = useRef(false);
  const expire = useRef(onExpire);
  const pausedRef = useRef(paused);
  useEffect(() => {
    expire.current = onExpire;
    pausedRef.current = paused;
  }, [onExpire, paused]);

  useEffect(() => {
    fired.current = false;
    let remaining = seconds * 1000;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (document.visibilityState === "visible" && !pausedRef.current)
        remaining -= now - last;
      last = now;
      setLeft(Math.max(0, remaining));
      if (remaining <= 0 && !fired.current) {
        fired.current = true;
        expire.current();
      }
    };
    const id = window.setInterval(tick, 100);
    const onVis = () => {
      last = performance.now();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [seconds]);

  const secs = Math.ceil(left / 1000);
  const frac = left / (seconds * 1000);
  return (
    <div
      className="flex items-center gap-3"
      aria-label={`${secs} seconds left`}
    >
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--panel)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={seconds}
        aria-valuenow={secs}
        aria-label="Time left"
      >
        <div
          className="h-full rounded-full bg-[var(--accent)] motion-safe:transition-[width] motion-safe:duration-100"
          style={{ width: `${frac * 100}%` }}
        />
      </div>
      <span
        className="w-8 text-right font-mono text-lg tabular-nums"
        aria-hidden="true"
      >
        {secs}
      </span>
    </div>
  );
}
