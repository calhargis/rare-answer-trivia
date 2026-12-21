/**
 * A pixel-art track whose shape comes from theme.motif. It is drawn from
 * rects on a 96 × 40 grid (one unit = one "pixel"):
 * road = a little car climbing a stepped mountain road with elevation posts;
 * stage = a tour bus hopping between stage stops.
 */

const W = 96;
const H = 40;
const X0 = 6;
const X1 = 89;

type Run = { x: number; len: number; y: number };

/** The track's height (top of the 2-pixel track) at each column from X0 to X1. */
function columns(motif: "road" | "stage", stops: number): number[] {
  const n = X1 - X0 + 1;
  if (motif === "road") {
    // Uneven steps: flat stretches, then short climbs.
    const steps = [9, 5, 4, 8, 4, 4, 9, 4, 4, 8, 5, 20];
    const ys: number[] = [];
    let y = 34;
    for (const len of steps) {
      for (let k = 0; k < len && ys.length < n; k++) ys.push(y);
      y -= 2;
    }
    while (ys.length < n) ys.push(ys[ys.length - 1]);
    return ys;
  }
  // Stage: a zigzag between stops, low then high.
  const count = Math.max(2, stops);
  const span = (n - 1) / (count - 1);
  return Array.from({ length: n }, (_, c) => {
    const seg = Math.min(count - 2, Math.floor(c / span));
    const t = (c - seg * span) / span;
    const from = seg % 2 === 0 ? 30 : 18;
    const to = seg % 2 === 0 ? 18 : 30;
    return Math.round((from + (to - from) * t) / 2) * 2;
  });
}

/** Joins neighboring columns of the same height into one rect each. */
function runs(ys: number[], from: number, to: number): Run[] {
  const out: Run[] = [];
  for (let c = from; c <= to; c++) {
    const last = out[out.length - 1];
    if (last && last.y === ys[c] && last.x + last.len === X0 + c) last.len++;
    else out.push({ x: X0 + c, len: 1, y: ys[c] });
  }
  return out;
}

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
  const f = Math.max(0, Math.min(1, fraction));
  const ys = columns(motif, stops);
  const last = ys.length - 1;
  const at = Math.round(f * last);
  const marks =
    motif === "stage"
      ? Array.from({ length: Math.max(2, stops) }, (_, i) =>
          Math.round((i / (Math.max(2, stops) - 1)) * last),
        )
      : [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * last));

  return (
    <figure className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="px-art px-box px-box-quiet block h-auto w-[calc(100%-8px)] bg-[var(--bg)] p-0"
        role="img"
        aria-label={label}
      >
        <Sky motif={motif} />
        {motif === "road" &&
          runs(ys, 0, last).map((r) => (
            <rect
              key={`m${r.x}`}
              x={r.x}
              y={r.y + 2}
              width={r.len}
              height={H - r.y - 2}
              fill="var(--panel)"
            />
          ))}
        {motif === "road" && (
          <g>
            {/* The slope runs off both edges; pines stand on its face. */}
            <rect x={0} y={36} width={X0} height={4} fill="var(--panel)" />
            <rect
              x={X1 + 1}
              y={ys[last] + 2}
              width={W - X1 - 1}
              height={H - ys[last] - 2}
              fill="var(--panel)"
            />
            {[
              [30, 36],
              [47, 34],
              [56, 37],
              [68, 30],
              [78, 35],
              [86, 26],
            ].map(([x, y]) => (
              <g key={`p${x}`} fill="var(--line)">
                <rect x={x} y={y - 3} width={1} height={1} />
                <rect x={x - 1} y={y - 2} width={3} height={1} />
                <rect x={x - 2} y={y - 1} width={5} height={1} />
                <rect x={x} y={y} width={1} height={1} />
              </g>
            ))}
          </g>
        )}
        {/* The whole track, with a riser wherever it steps. */}
        {ys.map((y, c) => {
          const prev = c === 0 ? y : ys[c - 1];
          const top = Math.min(y, prev);
          return (
            <rect
              key={`t${c}`}
              x={X0 + c}
              y={top}
              width={1}
              height={Math.abs(y - prev) + 2}
              fill={c <= at && f > 0 ? "var(--accent)" : "var(--line)"}
            />
          );
        })}
        {marks.map((c, i) =>
          motif === "stage" ? (
            <Stop key={i} x={X0 + c} y={ys[c]} lit={c <= at} />
          ) : (
            <Post
              key={i}
              x={X0 + c}
              y={ys[c]}
              lit={c <= at}
              flag={i === marks.length - 1}
            />
          ),
        )}
        <g transform={`translate(${X0 + at - 5} ${ys[at] - 6})`}>
          <g className="px-hop">{motif === "road" ? <Car /> : <Bus />}</g>
        </g>
      </svg>
      <figcaption className="mt-2 text-center text-xl text-[var(--muted)]">
        {label}
      </figcaption>
    </figure>
  );
}

/** A few fixed stars, and a moon for the stage. */
function Sky({ motif }: { motif: "road" | "stage" }) {
  const stars =
    motif === "road"
      ? [
          [6, 14],
          [22, 12],
          [27, 4],
          [38, 9],
          [49, 5],
          [58, 13],
          [10, 22],
        ]
      : [
          [5, 5],
          [17, 9],
          [30, 4],
          [44, 8],
          [57, 3],
          [70, 9],
          [83, 5],
          [91, 12],
          [24, 36],
          [66, 36],
        ];
  return (
    <g fill="var(--line)">
      {stars.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
      ))}
      {motif === "road" && (
        <g fill="var(--muted)">
          <rect x={13} y={5} width={4} height={6} />
          <rect x={12} y={6} width={6} height={4} />
        </g>
      )}
    </g>
  );
}

/** An elevation post beside the road; the last one carries a summit flag. */
function Post({
  x,
  y,
  lit,
  flag,
}: {
  x: number;
  y: number;
  lit: boolean;
  flag: boolean;
}) {
  const color = lit ? "var(--accent2)" : "var(--muted)";
  if (flag)
    return (
      <g>
        <rect x={x + 2} y={y - 9} width={1} height={9} fill="var(--fg)" />
        <rect x={x + 3} y={y - 9} width={3} height={3} fill={color} />
        <rect x={x + 3} y={y - 8} width={1} height={1} fill="var(--bg)" />
      </g>
    );
  return <rect x={x} y={y + 3} width={2} height={2} fill={color} />;
}

/** A small stage: a platform under the track with two lights above it. */
function Stop({ x, y, lit }: { x: number; y: number; lit: boolean }) {
  const color = lit ? "var(--accent2)" : "var(--muted)";
  return (
    <g>
      <rect x={x - 3} y={y + 2} width={7} height={2} fill={color} />
      <rect x={x - 2} y={y + 4} width={1} height={2} fill={color} />
      <rect x={x + 2} y={y + 4} width={1} height={2} fill={color} />
      <rect x={x} y={y + 5} width={1} height={1} fill={color} />
    </g>
  );
}

/** A little open-top car, 11 × 6, facing right. */
function Car() {
  return (
    <g>
      <rect x={5} y={0} width={1} height={2} fill="var(--fg)" />
      <rect x={3} y={1} width={2} height={1} fill="var(--fg)" />
      <rect x={1} y={2} width={9} height={1} fill="var(--accent2)" />
      <rect x={0} y={3} width={11} height={2} fill="var(--accent2)" />
      <rect x={10} y={3} width={1} height={1} fill="var(--fg)" />
      <rect x={2} y={4} width={2} height={2} fill="var(--fg)" />
      <rect x={7} y={4} width={2} height={2} fill="var(--fg)" />
    </g>
  );
}

/** A tour bus, 11 × 6, facing right. */
function Bus() {
  return (
    <g>
      <rect x={0} y={0} width={11} height={5} fill="var(--accent2)" />
      <rect x={1} y={1} width={2} height={2} fill="var(--bg)" />
      <rect x={4} y={1} width={2} height={2} fill="var(--bg)" />
      <rect x={7} y={1} width={3} height={2} fill="var(--bg)" />
      <rect x={10} y={4} width={1} height={1} fill="var(--fg)" />
      <rect x={2} y={4} width={2} height={2} fill="var(--fg)" />
      <rect x={7} y={4} width={2} height={2} fill="var(--fg)" />
    </g>
  );
}
