"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  draw,
  emit,
  newState,
  palette,
  step,
  stillState,
  type Motif,
  type SceneEvent,
  type SceneMode,
  type SceneState,
} from "./draw";

/** Milliseconds per frame: about 12 frames a second, which suits pixel art. */
const FRAME_MS = 83;

const HEIGHT = { full: 44, mini: 24, strip: 9 } as const;
const SLOT = {
  full: "h-[132px] sm:h-[176px]",
  mini: "h-[72px]",
  strip: "h-[27px] sm:h-[36px]",
} as const;

/**
 * The animated scene for a game's motif, on one small canvas scaled up with
 * hard pixels. It is decoration unless `label` is set. It stops on a still
 * frame for prefers-reduced-motion, and pauses while off-screen or hidden.
 */
export function Scene({
  motif,
  theme,
  progress = 0,
  mode = "idle",
  event,
  stops = 5,
  size = "full",
  label,
}: {
  motif: Motif;
  theme: { bg: string; fg: string; accent: string; accent2: string };
  /** 0..1: how far the vehicle has come. */
  progress?: number;
  mode?: SceneMode;
  event?: SceneEvent;
  stops?: number;
  /** `strip` is the progress line alone, for when the keyboard is open. */
  size?: keyof typeof HEIGHT;
  label?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<SceneState | null>(null);
  const live = useRef({ progress, mode, event, size, stops });
  const lastEvent = useRef(event?.id);
  const lastMode = useRef(mode);
  const redraw = useRef<() => void>(() => {});
  const pal = useMemo(() => palette(theme), [theme]);

  useEffect(() => {
    live.current = { progress, mode, event, size, stops };
    redraw.current();
  }, [progress, mode, event, size, stops]);

  useEffect(() => {
    const box = wrap.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!box || !cv || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia("(min-width: 640px)");
    let w = 0;
    let h = 0;
    let onScreen = true;
    let raf = 0;
    let last = 0;

    const fit = () => {
      const { size } = live.current;
      const scale = size === "mini" || !wide.matches ? 3 : 4;
      w = Math.ceil(box.clientWidth / scale);
      h = HEIGHT[size];
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
        cv.style.width = `${w * scale}px`;
        cv.style.height = `${h * scale}px`;
      }
    };

    const paint = () => {
      const { progress, mode, stops, size } = live.current;
      fit();
      if (w === 0) return;
      const s = still.matches
        ? stillState(progress, mode)
        : (state.current ??= newState(progress));
      draw(ctx, w, h, motif, pal, s, { hud: size !== "mini", stops });
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      last = now;
      const { progress, mode, event } = live.current;
      const s = (state.current ??= newState(progress));
      // The end replays the whole trip, from the start to the final spot.
      if (mode === "finale" && lastMode.current !== "finale") s.shown = 0;
      lastMode.current = mode;
      if (event && event.id !== lastEvent.current) {
        lastEvent.current = event.id;
        emit(s, event, w, h, motif, pal);
      }
      step(s, progress, mode);
      paint();
    };

    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      paint();
      if (!still.matches && onScreen && document.visibilityState === "visible")
        raf = requestAnimationFrame(tick);
    };
    redraw.current = () => {
      if (!raf) paint();
    };

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      sync();
    });
    io.observe(box);
    const ro = new ResizeObserver(() => paint());
    ro.observe(box);
    still.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      still.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      redraw.current = () => {};
    };
  }, [motif, pal]);

  return (
    <div
      ref={wrap}
      className={`px-scene ${SLOT[size]}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-scene={motif}
    >
      <canvas ref={canvas} />
    </div>
  );
}
