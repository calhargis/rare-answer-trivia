import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAllGames } from "@/lib/content";
import { matchOnce } from "@/lib/match";

type Case = {
  game: string;
  promptId: string;
  kind: string;
  input: string;
  expect: string | null;
};
const table: Case[] = JSON.parse(
  readFileSync("tests/fixtures/match-table.json", "utf8"),
);
const prompts = new Map(
  loadAllGames("games").games.map((g) => [g.config.slug, g.prompts]),
);

describe("200-case matching table from the launch games", () => {
  it("has 200 cases over both games", () => {
    expect(table).toHaveLength(200);
    expect(new Set(table.map((c) => c.game))).toEqual(
      new Set(["miata", "one-direction"]),
    );
  });

  it.each(
    table.map(
      (c) =>
        [
          `${c.game} ${c.promptId} ${c.kind}: ${JSON.stringify(c.input)}`,
          c,
        ] as const,
    ),
  )("%s", (_, c) => {
    const p = prompts.get(c.game)?.get(c.promptId);
    expect(p, "prompt exists").toBeDefined();
    const r = matchOnce(p!, c.input);
    expect(r.kind === "hit" ? r.answerId : null).toBe(c.expect);
  });
});
