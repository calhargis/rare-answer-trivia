/** Theme colors from game.json: CSS variables and a tier color scale that meets WCAG AA. */

type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as Rgb);
}

/** Black or white, whichever reads better on `bg`. Always at least 4.5:1. */
export function textOn(bg: string): string {
  return contrast(bg, "#000000") >= contrast(bg, "#ffffff")
    ? "#000000"
    : "#ffffff";
}

export type TierColor = { bg: string; fg: string };

/** n steps from a muted accent2 (common) to full accent (rarest). */
export function tierColors(
  accent: string,
  accent2: string,
  bg: string,
  n: number,
): TierColor[] {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    const base = i === 0 ? mix(accent2, bg, 0.55) : mix(accent2, accent, t);
    return { bg: base, fg: textOn(base) };
  });
}

export function themeVars(theme: {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
}): Record<string, string> {
  return {
    "--bg": theme.bg,
    "--fg": theme.fg,
    "--accent": theme.accent,
    "--accent2": theme.accent2,
    "--on-accent": textOn(theme.accent),
    "--muted": mix(theme.fg, theme.bg, 0.3),
    "--panel": mix(theme.bg, theme.fg, 0.08),
    "--line": mix(theme.bg, theme.fg, 0.25),
  };
}

export const FONT_STACKS = {
  system:
    "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "ui-serif, Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
} as const;
