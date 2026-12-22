import { describe, expect, it } from "vitest";
import {
  contrast,
  hexToRgb,
  luminance,
  mix,
  rgbToHex,
  textOn,
  themeVars,
  tierColors,
} from "@/lib/theme";
import {
  currentStreak,
  dayRecord,
  history,
  markHowToSeen,
  nextStreak,
  playerId,
  saveDay,
  seenHowTo,
  streak,
  type KV,
} from "@/lib/storage";

const store = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, v) => void data.set(key, v),
  };
};

describe("theme", () => {
  it("converts and mixes colors", () => {
    expect(hexToRgb("#ff8000")).toEqual([255, 128, 0]);
    expect(rgbToHex([255, 128, 0])).toBe("#ff8000");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("computes WCAG contrast", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1);
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(textOn("#ffffff")).toBe("#000000");
    expect(textOn("#000000")).toBe("#ffffff");
  });

  it.each([
    ["#e4572e", "#f2c14e", "#0f1a14"],
    ["#f2c14e", "#ffffff", "#0b1d3a"],
    ["#3a86ff", "#ffbe0b", "#101820"],
    ["#808080", "#7f7f7f", "#777777"],
  ])("tier colors from %s/%s meet AA (4.5:1)", (accent, accent2, bg) => {
    const scale = tierColors(accent, accent2, bg, 5);
    expect(scale).toHaveLength(5);
    for (const c of scale)
      expect(contrast(c.bg, c.fg)).toBeGreaterThanOrEqual(4.5);
  });

  it("handles a one-tier scale and sets CSS variables", () => {
    const [only] = tierColors("#ff0000", "#00ff00", "#000000", 1);
    expect(contrast(only.bg, only.fg)).toBeGreaterThanOrEqual(4.5);
    expect(
      themeVars({
        bg: "#000000",
        fg: "#ffffff",
        accent: "#ff0000",
        accent2: "#00ff00",
      }),
    ).toMatchObject({
      "--bg": "#000000",
      "--on-accent": "#000000",
    });
  });
});

describe("storage", () => {
  it("creates one player id and keeps it", () => {
    const s = store();
    const id = playerId(s, "g", () => "3b241101-e2bb-4255-8caf-4136c566a962");
    expect(playerId(s, "g", () => "other")).toBe(id);
    s.setItem("g:playerId", "garbage");
    expect(
      playerId(s, "g", () => "4b241101-e2bb-4255-8caf-4136c566a962"),
    ).toMatch(/^4b24/);
  });

  it("saves and reads day records per game", () => {
    const s = store();
    const rec = { outcomes: [], score: 120 };
    saveDay(s, "g", "2027-01-01", rec);
    expect(dayRecord(s, "g", "2027-01-01")).toEqual(rec);
    expect(dayRecord(s, "other", "2027-01-01")).toBeUndefined();
    expect(Object.keys(history(s, "g"))).toEqual(["2027-01-01"]);
  });

  it("survives corrupt JSON", () => {
    const s = store();
    s.setItem("g:history", "{nope");
    expect(history(s, "g")).toEqual({});
  });

  it("counts streaks of consecutive days", () => {
    expect(nextStreak(undefined, "2027-01-01")).toEqual({
      count: 1,
      last: "2027-01-01",
    });
    expect(nextStreak({ count: 3, last: "2027-01-01" }, "2027-01-02")).toEqual({
      count: 4,
      last: "2027-01-02",
    });
    expect(nextStreak({ count: 3, last: "2027-01-01" }, "2027-01-01")).toEqual({
      count: 3,
      last: "2027-01-01",
    });
    expect(nextStreak({ count: 3, last: "2027-01-01" }, "2027-01-03")).toEqual({
      count: 1,
      last: "2027-01-03",
    });
  });

  it("updates the streak on save, but not for archive plays", () => {
    const s = store();
    saveDay(s, "g", "2027-01-01", { outcomes: [], score: 1 });
    expect(saveDay(s, "g", "2027-01-02", { outcomes: [], score: 1 })).toEqual({
      count: 2,
      last: "2027-01-02",
    });
    expect(
      saveDay(s, "g", "2026-12-01", { outcomes: [], score: 1 }, false),
    ).toEqual({ count: 2, last: "2027-01-02" });
    expect(streak(s, "g")).toEqual({ count: 2, last: "2027-01-02" });
    expect(currentStreak(s, "g", "2027-01-03")).toBe(2);
    expect(currentStreak(s, "g", "2027-01-04")).toBe(0);
    expect(currentStreak(store(), "g", "2027-01-04")).toBe(0);
  });

  it("remembers How to Play", () => {
    const s = store();
    expect(seenHowTo(s, "g")).toBe(false);
    markHowToSeen(s, "g");
    expect(seenHowTo(s, "g")).toBe(true);
  });
});

describe("favicon", async () => {
  const { faviconDataUrl, faviconLetter, faviconSvg, glyphPath } =
    await import("@/lib/icon");
  it("draws the first letter as pixels on the accent color", () => {
    const svg = faviconSvg("pop-up", { accent: "#e4572e", bg: "#0f1a14" });
    expect(svg).toContain('fill="#e4572e"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain(`d="${glyphPath("P")}"`);
    expect(svg).not.toContain("<text");
    expect(faviconLetter("pop-up")).toBe("P");
    expect(faviconLetter("1 up")).toBe("1");
    expect(faviconLetter("!!!")).toBe("?");
    expect(faviconSvg("!!!", { accent: "#000000", bg: "#000000" })).toContain(
      `d="${glyphPath("?")}"`,
    );
    expect(faviconDataUrl("A", { accent: "#000000", bg: "#ffffff" })).toMatch(
      /^data:image\/svg\+xml,/,
    );
  });
  it("has a 5 × 7 glyph for every letter and digit", () => {
    // P: 4 + 2 + 2 + 4 + 1 + 1 + 1 lit pixels.
    expect(glyphPath("P").match(/M/g)).toHaveLength(15);
    expect(glyphPath("P").startsWith("M0 0h1v1h-1z")).toBe(true);
    const all = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?";
    const paths = [...all].map(glyphPath);
    expect(new Set(paths).size).toBe(all.length);
    for (const p of paths) expect(p).toMatch(/^(M\d \dh1v1h-1z)+$/);
    // An unknown character falls back to "?".
    expect(glyphPath("é")).toBe(glyphPath("?"));
  });
});
