import { describe, expect, it } from "vitest";
import { loadAllGames } from "@/lib/content";
import { hostRewrites } from "@/lib/domains";
import {
  estimateCommands,
  lastDays,
  rankMisses,
  reportMarkdown,
  tierMix,
  usageWarnings,
  type UsageReport,
} from "@/lib/ops";

const demo = loadAllGames("tests/fixtures/games").games[0];
const ids = demo.schedule["2027-01-10"];

describe("ops", () => {
  it("lists the last N days, oldest first", () => {
    expect(lastDays("2027-01-10", 3)).toEqual([
      "2027-01-08",
      "2027-01-09",
      "2027-01-10",
    ]);
  });

  it("ranks rejected inputs across days and maps them to prompts", () => {
    const rows = rankMisses(demo, {
      "2027-01-10": { "0:octember": 5, "1:pluto": 9, "9:ghost": 3 },
      "2027-01-09": { "0:octember": 2 },
      "2099-01-01": { "0:unscheduled": 4 },
    });
    expect(rows[0]).toMatchObject({
      promptId: ids[1],
      input: "pluto",
      count: 9,
    });
    expect(rows.find((r) => r.input === "octember")).toMatchObject({
      promptId: ids[0],
      count: 5,
    });
    expect(
      rows.find((r) => r.input === "octember" && r.count === 2),
    ).toBeDefined();
    expect(
      rows.some((r) => r.input === "ghost" || r.input === "unscheduled"),
    ).toBe(false);
    expect(
      rankMisses(demo, { "2027-01-10": { "1:a": 1, "1:b": 2 } }, 1),
    ).toHaveLength(1);
  });

  it("computes the tier mix weighted by answers", () => {
    const months = demo.prompts.get(ids[0])!;
    const common = months.answers[0].id;
    const r = tierMix(demo, {
      "2027-01-10": {
        plays: 100,
        counts: { [`0:${common}`]: 60, "0:nope": 3, "7:x": 1 },
      },
    });
    expect(r.answers).toBe(60);
    expect(r.mix[0]).toBe(1);
    expect(tierMix(demo, {}).mix.every((m) => m === 0)).toBe(true);
  });

  it("estimates Upstash commands", () => {
    // 10 plays: 30 + 50 answers + 5 misses, plus 2 game-days of snapshot reads.
    expect(estimateCommands([{ plays: 10, answers: 50, misses: 5 }], 2)).toBe(
      30 + 50 + 5 + 300,
    );
  });

  it("flags usage at 60% or more", () => {
    const base = {
      vercel: [
        {
          name: "CDN Requests",
          used: 1,
          limit: 2,
          unit: "requests",
          percentUsed: 61,
        },
      ],
      upstash: {
        estimatedCommands: 1,
        limit: 500_000,
        percentUsed: 70,
        note: "",
      },
    };
    expect(usageWarnings(base)).toEqual([
      "Vercel CDN Requests at 61.0%",
      "Upstash commands at about 70.0% (estimate)",
    ]);
    expect(
      usageWarnings({
        ...base,
        vercel: { error: "x" },
        upstash: { ...base.upstash, percentUsed: 1 },
      }),
    ).toEqual([]);
  });

  it("renders the weekly report", () => {
    const usage: UsageReport = {
      vercel: [
        {
          name: "CDN Requests",
          used: 137,
          limit: 1_000_000,
          unit: "requests",
          percentUsed: 0.0137,
        },
      ],
      upstash: {
        estimatedCommands: 1234,
        limit: 500_000,
        percentUsed: 0.2,
        note: "Estimate.",
      },
      warnings: [],
    };
    const md = reportMarkdown({
      date: "2027-01-10",
      runway: [{ game: "demo", days: 3, low: true }],
      misses: [
        {
          game: "demo",
          rows: [
            {
              promptId: "dm-0001",
              promptText: "Name a color",
              input: "blurple",
              count: 4,
            },
          ],
        },
        { game: "empty", rows: [] },
      ],
      tiers: [
        {
          game: "demo",
          mix: [0.5, 0.5, 0, 0, 0],
          answers: 2,
          names: ["A", "B", "C", "D", "E"],
        },
      ],
      usage,
    });
    expect(md).toContain("# Weekly report 2027-01-10");
    expect(md).toContain("| demo | 3 | ⚠️ under 14 |");
    expect(md).toContain("| 4 | dm-0001: Name a color | `blurple` |");
    expect(md).toContain("about 1,234 of 500,000 commands");
    expect(md).toContain("A 50% (target 35%)");
    expect(md).toContain("None.");
    expect(
      reportMarkdown({
        date: "d",
        runway: [],
        misses: [],
        tiers: [],
        usage: { ...usage, vercel: { error: "no auth" }, warnings: ["x"] },
      }),
    ).toContain("Vercel usage unavailable: no auth");
  });
});

describe("hostRewrites", () => {
  it("rewrites a game's domain root and pages, never the API or assets", () => {
    const r = hostRewrites([
      { slug: "one-direction", domains: [] },
      { slug: "miata", domains: ["popup.example", "www.popup.example"] },
    ]);
    expect(r).toHaveLength(4);
    expect(r[0]).toEqual({
      source: "/",
      has: [{ type: "host", value: "popup.example" }],
      destination: "/miata",
    });
    expect(r[1].source).toBe("/:page(about|archive)");
    expect(
      r.every((x) => !x.source.includes("api") && !x.source.includes("_next")),
    ).toBe(true);
  });
});
