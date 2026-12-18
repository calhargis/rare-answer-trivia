/** A small SVG favicon from a game's theme: the first letter of its name on the accent color. */
import { textOn } from "./theme";

export function faviconSvg(
  name: string,
  theme: { accent: string; bg: string },
): string {
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${theme.accent}"/>` +
    `<text x="32" y="45" font-family="system-ui,sans-serif" font-size="40" font-weight="800" text-anchor="middle" fill="${textOn(theme.accent)}">${letter}</text>` +
    `</svg>`
  );
}

export function faviconDataUrl(
  name: string,
  theme: { accent: string; bg: string },
): string {
  return `data:image/svg+xml,${encodeURIComponent(faviconSvg(name, theme))}`;
}
