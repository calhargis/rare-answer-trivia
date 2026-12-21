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
  const low = secs <= 5;
  return (
    <div
      className="flex items-center gap-3"
      aria-label={`${secs} seconds left`}
    >
      {/* One block per second; the last five change color. */}
      <div
        className="px-meter flex-1"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={seconds}
        aria-valuenow={secs}
        aria-label="Time left"
        data-low={low ? "" : undefined}
      >
        {Array.from({ length: seconds }, (_, n) => (
          <span key={n} data-on={n < secs ? "" : undefined} />
        ))}
      </div>
      <span
        className={`px-title w-10 text-right text-base tabular-nums ${low ? "px-blink text-[var(--accent2)]" : ""}`}
        aria-hidden="true"
      >
        {secs}
      </span>
    </div>
  );
}
