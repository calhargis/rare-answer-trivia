/**
 * The living scene: a tiny sprite renderer for one low-resolution canvas.
 * Everything is original art drawn from rectangles, colored only by the
 * game's theme. `road` is a mountain road at dusk; `stage` is a night tour.
 */
import { mix } from "@/lib/theme";

export type Motif = "road" | "stage";
export type SceneMode = "idle" | "play" | "finale";
export type SceneEvent = {
  /** A new id plays the event once. */
  id: number;
  kind: "hit" | "miss";
  /** 0 = most common tier … 1 = rarest tier. */
  level: number;
};

export type Palette = {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
  glow: string[];
  far: string;
  near: string;
  tree: string;
  road: string;
  shoulder: string;
  rail: string;
  line: string;
  dark: string;
  bodyShade: string;
  lit: string;
};

export function palette(theme: {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
}): Palette {
  const { bg, fg, accent, accent2 } = theme;
  return {
    bg,
    fg,
    accent,
    accent2,
    glow: [mix(bg, accent, 0.1), mix(bg, accent, 0.2), mix(bg, accent, 0.32)],
    far: mix(bg, fg, 0.1),
    near: mix(bg, fg, 0.18),
    tree: mix(bg, fg, 0.3),
    road: mix(bg, fg, 0.26),
    shoulder: mix(bg, "#000000", 0.35),
    rail: mix(bg, fg, 0.55),
    line: mix(bg, fg, 0.25),
    dark: mix(bg, "#000000", 0.6),
    bodyShade: mix(accent, "#000000", 0.3),
    lit: mix(accent2, "#ffffff", 0.4),
  };
}

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  gravity: number;
  delay: number;
};

export type SceneState = {
  /** Frame counter. */
  t: number;
  /** World scroll, in pixels of the nearest layer. */
  scroll: number;
  speed: number;
  /** Progress as drawn; it eases toward the real progress. */
  shown: number;
  boost: number;
  /** Frames left of the "stumble" after a miss. */
  stumble: number;
  /** 0 → 1 as the flag or spotlight comes up at the end. */
  park: number;
  particles: Particle[];
};

export function newState(shown = 0): SceneState {
  return {
    t: 0,
    scroll: 0,
    speed: 1,
    shown,
    boost: 0,
    stumble: 0,
    park: 0,
    particles: [],
  };
}

/** A still frame for reduced motion: progress in place, nothing mid-move. */
export function stillState(progress: number, mode: SceneMode): SceneState {
  return {
    ...newState(progress),
    t: 5,
    scroll: 40,
    speed: 0,
    park: mode === "finale" ? 1 : 0,
  };
}

/** Deterministic noise in 0..1. */
function rnd(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function tri(u: number): number {
  const f = u - Math.floor(u);
  return Math.abs(f * 2 - 1);
}

const CAR_W = 26;
const BUS_W = 30;

function vehicleX(w: number, motif: Motif): number {
  return Math.max(2, Math.round(w * 0.3) - (motif === "road" ? 13 : 15));
}

/** Advances the scene by one frame toward the real progress. */
export function step(s: SceneState, progress: number, mode: SceneMode): void {
  s.t++;
  const gap = progress - s.shown;
  // Ease in, but never slower than a hundredth a frame, so it always arrives.
  const move = Math.max(Math.abs(gap) * 0.14, 0.01);
  if (Math.abs(gap) <= move) s.shown = progress;
  else s.shown += Math.sign(gap) * move;

  let want = mode === "idle" ? 0.6 : 1;
  if (mode === "finale") want = s.shown === progress ? 0 : 2;
  if (s.stumble > 0) {
    s.stumble--;
    want = 0.15;
  }
  s.speed += (want + s.boost - s.speed) * 0.25;
  if (s.speed < 0.12 && want === 0) s.speed = 0;
  s.boost *= 0.9;
  s.scroll += s.speed;
  if (mode === "finale" && s.speed === 0) s.park = Math.min(1, s.park + 0.08);
  else if (mode !== "finale") s.park = 0;

  for (const p of s.particles) {
    if (p.delay > 0) {
      p.delay--;
      continue;
    }
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.life--;
  }
  s.particles = s.particles.filter((p) => p.life > 0);
}

/** Starts the scene's answer to a hit or a miss. */
export function emit(
  s: SceneState,
  ev: SceneEvent,
  w: number,
  h: number,
  motif: Motif,
  pal: Palette,
): void {
  const vx = vehicleX(w, motif);
  const ground = h - 4;
  if (ev.kind === "miss") {
    s.stumble = 12;
    for (let i = 0; i < 5; i++)
      s.particles.push({
        x: vx + 2 + rnd(s.t + i) * 6,
        y: ground - 2,
        vx: -0.4 - rnd(s.t + i * 3) * 0.5,
        vy: -0.25 - rnd(s.t + i * 7) * 0.3,
        life: 8 + i,
        color: pal.rail,
        gravity: 0,
        delay: i,
      });
    return;
  }
  s.boost = 1 + ev.level * 3;
  const colors = [pal.accent2, pal.fg, pal.accent];
  // A puff for a common answer; more and faster sparks for a rarer one.
  const n = Math.round(4 + ev.level * 22);
  for (let i = 0; i < n; i++) {
    const a = rnd(s.t * 3 + i) * Math.PI;
    const v = 0.5 + rnd(s.t * 5 + i) * (0.6 + ev.level * 1.6);
    s.particles.push({
      x: vx + (motif === "road" ? CAR_W : BUS_W) / 2,
      y: ground - 8,
      vx: Math.cos(a) * v - 0.4,
      vy: -Math.sin(a) * v - 0.3,
      life: 8 + Math.round(rnd(i + s.t) * 8 + ev.level * 8),
      color: ev.level < 0.2 ? pal.rail : colors[i % 3],
      gravity: 0.09,
      delay: 0,
    });
  }
  // The rarest tier also sets off fireworks in the sky.
  if (ev.level >= 0.99)
    for (let b = 0; b < 3; b++) {
      const cx = w * (0.3 + rnd(s.t + b * 11) * 0.6);
      const cy = 5 + rnd(s.t + b * 17) * (h * 0.3);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        s.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * 0.9,
          vy: Math.sin(a) * 0.9,
          life: 9,
          color: colors[(i + b) % 3],
          gravity: 0.03,
          delay: 2 + b * 4,
        });
      }
    }
}

type Ctx = CanvasRenderingContext2D;

function px(c: Ctx, color: string, x: number, y: number, w = 1, h = 1): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Draws rows of characters; `map` gives each character its color. */
function sprite(
  c: Ctx,
  rows: string[],
  x: number,
  y: number,
  map: Record<string, string>,
): void {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let i = 0;
    while (i < row.length) {
      const ch = row[i];
      let j = i + 1;
      while (j < row.length && row[j] === ch) j++;
      const color = map[ch];
      if (color) px(c, color, x + i, y + r, j - i, 1);
      i = j;
    }
  }
}

function stars(c: Ctx, w: number, h: number, s: SceneState, pal: Palette) {
  const n = Math.round(w / 7);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd(i * 3 + 1) * w);
    const y = Math.floor(rnd(i * 5 + 2) * (h * 0.55));
    // Each star dims for a few frames on its own slow beat.
    const dim = (Math.floor(s.t / 6) + i * 7) % 11 === 0;
    px(c, dim ? pal.line : i % 4 === 0 ? pal.fg : pal.rail, x, y);
  }
}

function moon(c: Ctx, x: number, y: number, pal: Palette) {
  px(c, pal.rail, x + 1, y, 4, 6);
  px(c, pal.rail, x, y + 1, 6, 4);
  px(c, pal.line, x + 3, y + 2, 2, 2);
}

function wheel(c: Ctx, x: number, y: number, spin: number, pal: Palette) {
  px(c, pal.dark, x, y, 4, 2);
  px(c, pal.dark, x + 1, y + 2, 2, 1);
  px(c, pal.rail, x + 1, y, 2, 2);
  const hub = [
    [1, 0],
    [2, 0],
    [2, 1],
    [1, 1],
  ][spin & 3];
  px(c, pal.fg, x + hub[0], y + hub[1]);
}

const CAR = [
  "............HH............",
  "...........HHHH.W.........",
  "..........SSHH...W........",
  "..BBBBBBBBSSSSBBBBWBBBB...",
  ".TBBBBBBBBBBBBBBBBBBBBBBB.",
  "TBBBBBBBBBBBDBBBBBBBBBBBBL",
  "BBDDDDDDDDDDDDDDDDDDDDDDBL",
  "BBB....BBBBBBBBBBB....BBB.",
];

const BUS = [
  "..RRRRRRRRRRRRRRRRRRRRRRRRR...",
  ".BBBBBBBBBBBBBBBBBBBBBBBBBBB..",
  "BBWWWBwwwBWWWBWWWBwwwBWWWBWWB.",
  "BBWWWBwwwBWWWBWWWBwwwBWWWBWWWB",
  "BBWWWBwwwBWWWBWWWBwwwBWWWBWWWB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBL",
  "TBBBBBBBBBBBBBBBBBBBBBBBBBBBBL",
  "BBB....BBBBBBBBBBBBBBB....BBBB",
];

function vehicle(
  c: Ctx,
  w: number,
  h: number,
  motif: Motif,
  s: SceneState,
  pal: Palette,
) {
  const road = motif === "road";
  const rows = road ? CAR : BUS;
  const x = vehicleX(w, motif);
  const moving = s.speed > 0;
  // The body bobs one pixel; a stumble makes it hop and land.
  let lift = moving && (s.t >> 2) % 2 === 0 ? 1 : 0;
  if (s.stumble > 0)
    lift = [0, 1, 3, 4, 3, 1, 0, 1, 2, 1, 0, 0][12 - s.stumble];
  const wheelsY = h - 4 - 3;
  const y = wheelsY - rows.length + 1 - lift;
  const blink = (s.t >> 3) % 2 === 0;
  sprite(c, rows, x, y, {
    B: road ? pal.accent : pal.accent2,
    D: pal.bodyShade,
    R: mix(pal.accent2, "#000000", 0.3),
    A: pal.accent,
    H: pal.fg,
    S: pal.dark,
    W: road ? pal.lit : pal.bg,
    w: road ? pal.rail : moving && (s.t >> 5) % 3 === 0 ? pal.bg : pal.lit,
    L: pal.lit,
    T: blink ? pal.fg : road ? pal.accent2 : pal.accent,
  });
  const spin = moving ? Math.floor(s.scroll / 2) : 0;
  const wx = road ? [3, 18] : [3, 22];
  for (const dx of wx) wheel(c, x + dx, wheelsY, spin, pal);
  // Headlights reach ahead.
  const front = x + rows[0].length;
  const ly = y + (road ? 5 : 7);
  px(c, pal.lit, front, ly, 2, 1);
  px(c, mix(pal.road, pal.lit, 0.35), front + 2, ly + 1, 5, 1);
  if (s.stumble > 0) {
    // A startled "!" over the roof.
    px(c, pal.fg, x + 12, y - 6, 2, 3);
    px(c, pal.fg, x + 12, y - 2, 2, 1);
  }
}

function roadScene(c: Ctx, w: number, h: number, s: SceneState, pal: Palette) {
  const top = h - 9;
  // Dusk glow on the horizon; the ridges sink as the car climbs.
  for (let i = 0; i < 3; i++) px(c, pal.glow[i], 0, top - 15 + i * 5, w, 5);
  stars(c, w, top - 12, s, pal);
  moon(c, w - 14, 9, pal);
  const sink = Math.round(s.shown * 8);
  for (let x = 0; x < w; x++) {
    const u = x + s.scroll * 0.12;
    const far = Math.floor(4 + 12 * tri(u / 41) + 3 * tri(u / 9)) - sink;
    if (far > 0) px(c, pal.far, x, top - far, 1, far);
  }
  for (let x = 0; x < w; x++) {
    const u = x + s.scroll * 0.35 + 50;
    const near =
      Math.floor(2 + 8 * tri(u / 29) + 2 * tri(u / 7)) - Math.round(sink / 2);
    if (near > 0) px(c, pal.near, x, top - near, 1, near);
  }
  // Pines.
  const off = s.scroll * 1.1;
  for (let i = Math.floor(off / 19) - 1; i < (off + w) / 19 + 1; i++) {
    if (rnd(i * 13) < 0.4) continue;
    const x = Math.floor(i * 19 + rnd(i) * 9 - off);
    px(c, pal.tree, x, top - 6);
    px(c, pal.tree, x - 1, top - 5, 3, 2);
    px(c, pal.tree, x - 2, top - 3, 5, 2);
    px(c, pal.line, x, top - 1);
  }
  // Road, guard rail and center dashes.
  px(c, pal.road, 0, top, w, 6);
  px(c, pal.shoulder, 0, top + 6, w, 3);
  px(c, pal.rail, 0, top - 2, w, 1);
  const r = Math.floor(s.scroll * 1.6) % 7;
  for (let x = -r; x < w; x += 7) px(c, pal.rail, x, top - 1, 1, 1);
  const d = Math.floor(s.scroll * 2) % 10;
  for (let x = -d; x < w; x += 10) px(c, pal.rail, x, top + 2, 5, 1);
  vehicle(c, w, h, "road", s, pal);
  if (s.park > 0) {
    // A summit flag goes up beside the parked car.
    const fx = vehicleX(w, "road") + CAR_W + 6;
    const up = Math.round(13 * s.park);
    px(c, pal.fg, fx, top - up, 1, up + 1);
    if (s.park === 1) {
      const wave = (s.t >> 2) % 2;
      px(c, pal.accent2, fx + 1, top - 13 + wave, 3, 3);
      px(c, pal.accent2, fx + 4, top - 13 + (1 - wave), 3, 3);
    }
  }
}

function skyline(
  c: Ctx,
  w: number,
  base: number,
  off: number,
  seed: number,
  tall: number,
  color: string,
  s: SceneState,
  pal: Palette,
) {
  for (let i = Math.floor(off / 9) - 1; i < (off + w) / 9 + 1; i++) {
    const bw = 6 + Math.floor(rnd(i * 3 + seed) * 4);
    const bh = 4 + Math.floor(rnd(i * 7 + seed) * tall);
    const x = Math.floor(i * 9 - off);
    px(c, color, x, base - bh, bw, bh);
    for (let wy = 2; wy < bh - 1; wy += 3)
      for (let wx = 1; wx < bw - 1; wx += 2) {
        const k = i * 31 + wx * 7 + wy * 13 + seed;
        if (rnd(k) < 0.72) continue;
        // A few windows switch off and on, slowly.
        if ((Math.floor(s.t / 30) + k) % 6 === 0) continue;
        px(c, mix(color, pal.accent2, 0.55), x + wx, base - bh + wy);
      }
  }
}

function beam(
  c: Ctx,
  x0: number,
  angle: number,
  reach: number,
  color: string,
  alpha: number,
) {
  c.globalAlpha = alpha;
  c.fillStyle = color;
  for (let y = 0; y < reach; y++) {
    const cx = x0 + Math.tan(angle) * y;
    const half = 1 + y * 0.14;
    c.fillRect(Math.round(cx - half), y, Math.round(half * 2), 1);
  }
  c.globalAlpha = 1;
}

function stageScene(c: Ctx, w: number, h: number, s: SceneState, pal: Palette) {
  const top = h - 9;
  px(c, pal.glow[0], 0, top - 6, w, 6);
  stars(c, w, top - 14, s, pal);
  moon(c, 8, 8, pal);
  skyline(c, w, top, s.scroll * 0.15, 1, 16, pal.far, s, pal);
  skyline(c, w, top, s.scroll * 0.4 + 40, 9, 9, pal.near, s, pal);
  // Stage lights sweep the sky; at the end one finds the bus.
  const bx = vehicleX(w, "stage") + BUS_W / 2;
  const sweep = s.t * 0.07;
  if (s.park < 1) {
    beam(c, w * 0.22, Math.sin(sweep) * 0.6, top, pal.accent2, 0.13);
    beam(c, w * 0.74, Math.sin(sweep * 0.8 + 2) * 0.6, top, pal.accent, 0.13);
  }
  if (s.park > 0) {
    const x0 = w * 0.55;
    beam(c, x0, Math.atan2(bx - x0, top - 4), top + 4, pal.lit, 0.3 * s.park);
  }
  // Street, lamps and lane dashes.
  px(c, pal.road, 0, top, w, 6);
  px(c, pal.shoulder, 0, top + 6, w, 3);
  const lo = s.scroll * 1.6;
  for (let i = Math.floor(lo / 31) - 1; i < (lo + w) / 31 + 1; i++) {
    const x = Math.floor(i * 31 - lo);
    px(c, pal.line, x, top - 9, 1, 9);
    px(c, pal.line, x, top - 9, 3, 1);
    px(c, pal.lit, x + 2, top - 8, 1, 1);
  }
  const d = Math.floor(s.scroll * 2) % 10;
  for (let x = -d; x < w; x += 10) px(c, pal.rail, x, top + 2, 5, 1);
  vehicle(c, w, h, "stage", s, pal);
  // The crowd in front bobs; now and then someone waves.
  const co = Math.floor(s.scroll * 2.4);
  for (let x = -(co % 3); x < w; x += 3) {
    const id = Math.floor((x + co) / 3);
    const beat = s.park === 1 ? 2 : 4;
    const up = (Math.floor(s.t / beat) + id) % 3 === 0 ? 1 : 0;
    const tall = rnd(id * 5) > 0.5 ? 1 : 0;
    const y = h - 3 - up - tall;
    px(c, pal.dark, x, y, 2, h - y);
    if ((Math.floor(s.t / 8) + id * 3) % 9 === 0)
      px(c, pal.dark, x + 2, y - 2, 1, 3);
  }
}

/** The progress strip across the top: marks, a filled line and a small pip. */
function hud(
  c: Ctx,
  w: number,
  y: number,
  motif: Motif,
  stops: number,
  s: SceneState,
  pal: Palette,
) {
  const x0 = 5;
  const x1 = w - 9;
  const at = Math.round(x0 + (x1 - x0) * s.shown);
  px(c, pal.line, x0, y, x1 - x0 + 1, 1);
  if (at > x0) px(c, pal.accent, x0, y, at - x0, 1);
  const n = motif === "stage" ? Math.max(2, stops) : 5;
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / (n - 1));
    const color = x <= at ? pal.accent2 : pal.rail;
    if (motif === "stage") px(c, color, x - 1, y - 1, 3, 3);
    else px(c, color, x, y - 1, 1, 3);
  }
  if (motif === "road") {
    px(c, pal.fg, x1 + 2, y - 3, 1, 5);
    px(c, pal.accent2, x1 + 3, y - 3, 3, 2);
  }
  // The pip: a three-pixel-tall vehicle riding the line.
  px(c, pal.fg, at - 2, y - 3, 5, 2);
  px(c, pal.accent2, at - 1, y - 3, 3, 1);
  px(c, pal.dark, at - 2, y - 1, 1, 1);
  px(c, pal.dark, at + 2, y - 1, 1, 1);
}

export function draw(
  c: Ctx,
  w: number,
  h: number,
  motif: Motif,
  pal: Palette,
  s: SceneState,
  opts: { hud: boolean; stops: number },
): void {
  px(c, pal.bg, 0, 0, w, h);
  // Too short for a landscape (the keyboard is open): the strip alone.
  if (h < 16) {
    stars(c, w, h * 2, s, pal);
    hud(c, w, h - 3, motif, opts.stops, s, pal);
    return;
  }
  if (motif === "road") roadScene(c, w, h, s, pal);
  else stageScene(c, w, h, s, pal);
  for (const p of s.particles)
    if (p.delay <= 0)
      px(c, p.color, p.x, p.y, p.life > 3 ? 2 : 1, p.life > 3 ? 2 : 1);
  if (opts.hud) hud(c, w, 4, motif, opts.stops, s, pal);
}
