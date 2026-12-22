/** A small pixel-art SVG favicon from a game's theme: the first letter of its name, drawn as pixels on the accent color. */
import { textOn } from "./theme";

/** A 5 × 7 pixel font: each glyph is 7 rows of 5 bits, top row first. */
const GLYPHS: Record<string, string> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 11011 10001",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  "?": "01110 10001 00001 00010 00100 00000 00100",
};

/** The letter a favicon shows: the first letter or digit of the name, else "?". */
export function faviconLetter(name: string): string {
  return (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
}

/** An SVG path for a glyph, one 1 × 1 square per lit pixel. */
export function glyphPath(letter: string): string {
  return (GLYPHS[letter] ?? GLYPHS["?"])
    .split(" ")
    .flatMap((row, y) =>
      [...row].flatMap((bit, x) => (bit === "1" ? [`M${x} ${y}h1v1h-1z`] : [])),
    )
    .join("");
}

export function faviconSvg(
  name: string,
  theme: { accent: string; bg: string },
): string {
  const ink = textOn(theme.accent);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">` +
    // A square with its corner pixels cut off, and a hard shadow line below.
    `<path fill="${theme.accent}" d="M1 0h14v1h1v14h-1v1H1v-1H0V1h1z"/>` +
    `<path fill="${ink}" opacity="0.25" d="M1 14h14v1H1z"/>` +
    `<path fill="${ink}" transform="translate(3 1) scale(2)" d="${glyphPath(faviconLetter(name))}"/>` +
    `</svg>`
  );
}

export function faviconDataUrl(
  name: string,
  theme: { accent: string; bg: string },
): string {
  return `data:image/svg+xml,${encodeURIComponent(faviconSvg(name, theme))}`;
}
