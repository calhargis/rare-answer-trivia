"use client";

import { useEffect, useRef, useState } from "react";

/**
 * An SVG track whose shape comes from theme.motif:
 * road = a winding mountain road with elevation markers; stage = a tour path with stops.
 */
export function ProgressTrack({
  motif,
  fraction,
  label,
  stops,
}: {
  motif: "road" | "stage";
  fraction: number;
  label: string;
  stops: number;
}) {
  const path = useRef<SVGPathElement>(null);
  const [dot, setDot] = useState({ x: 10, y: 110 });
  const f = Math.max(0, Math.min(1, fraction));
  const d =
    motif === "road"
      ? "M10,110 C70,112 60,80 110,78 S170,52 200,46 S250,22 290,14"
      : "M10,90 C60,40 90,110 140,70 S220,20 290,50";

  useEffect(() => {
    const p = path.current;
    if (!p || typeof p.getTotalLength !== "function") return;
    const pt = p.getPointAtLength(p.getTotalLength() * f);
    setDot({ x: pt.x, y: pt.y });
  }, [f, d]);

  const stopPoints =
    motif === "stage"
      ? Array.from({ length: stops }, (_, i) =>
          stops === 1 ? 0 : i / (stops - 1),
        )
      : [0, 0.25, 0.5, 0.75, 1];

  return (
    <figure className="w-full">
      <svg
        viewBox="0 0 300 120"
        className="h-auto w-full"
        role="img"
        aria-label={label}
      >
        <path
          ref={path}
          d={d}
          fill="none"
          stroke="var(--line)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d={d}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="10"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${f} 1`}
        />
        {motif === "road" && (
          <path
            d={d}
            fill="none"
            stroke="var(--bg)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            opacity="0.7"
          />
        )}
        <StopMarks d={d} at={stopPoints} motif={motif} />
        <circle
          cx={dot.x}
          cy={dot.y}
          r="8"
          fill="var(--accent2)"
          stroke="var(--bg)"
          strokeWidth="3"
        />
      </svg>
      <figcaption className="mt-1 text-center text-sm text-[var(--muted)]">
        {label}
      </figcaption>
    </figure>
  );
}

function StopMarks({
  d,
  at,
  motif,
}: {
  d: string;
  at: number[];
  motif: "road" | "stage";
}) {
  const ref = useRef<SVGPathElement>(null);
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  useEffect(() => {
    const p = ref.current;
    if (!p || typeof p.getTotalLength !== "function") return;
    const len = p.getTotalLength();
    setPts(at.map((t) => p.getPointAtLength(len * t)));
  }, [d, at]);
  return (
    <g>
      <path ref={ref} d={d} fill="none" stroke="none" />
      {pts.map((pt, i) =>
        motif === "stage" ? (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r="4"
            fill="var(--bg)"
            stroke="var(--fg)"
            strokeWidth="2"
          />
        ) : (
          <line
            key={i}
            x1={pt.x}
            y1={pt.y - 9}
            x2={pt.x}
            y2={pt.y - 15}
            stroke="var(--muted)"
            strokeWidth="2"
          />
        ),
      )}
    </g>
  );
}
