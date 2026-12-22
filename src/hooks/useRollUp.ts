import { useEffect, useRef, useState } from "react";

/** Frames a roll takes, at the screen's refresh rate (about 0.8 s at 60 Hz). */
const FRAMES = 48;

/**
 * Counts from the last shown number up (or down) to `value`, like an arcade
 * score. With prefers-reduced-motion it shows `value` at once.
 */
export function useRollUp(value: number): number {
  const [shown, setShown] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = current.current;
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame = still ? FRAMES : frame + 1;
      const next = Math.round(from + ((value - from) * frame) / FRAMES);
      current.current = next;
      setShown(next);
      if (frame < FRAMES) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}
