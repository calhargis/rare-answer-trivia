import { describe, expect, it } from "vitest";
import {
  allowedEdits,
  buildIndex,
  editDistance,
  matchAnswer,
  matchOnce,
  type MatchablePrompt,
} from "@/lib/match";

const colors: MatchablePrompt = {
  answers: [
    { id: "classic-red", display: "Classic Red", aliases: ["red"] },
    { id: "mariner-blue", display: "Mariner Blue", aliases: [] },
    {
      id: "evolution-orange",
      display: "Evolution Orange",
      aliases: ["evo orange"],
    },
    { id: "crystal-white", display: "Crystal White", aliases: [] },
    { id: "crystal-blue", display: "Crystal Blue", aliases: [] },
    { id: "sunburst-yellow", display: "Sunburst Yellow", aliases: [] },
  ],
};

const codes: MatchablePrompt = {
  answers: [
    { id: "na6", display: "NA6" },
    { id: "na8", display: "NA8" },
    { id: "b6", display: "1.6 L B6" },
    { id: "bp", display: "1.8 L BP" },
    { id: "nc1", display: "NC1" },
  ],
};

const hit = (p: MatchablePrompt, input: string) => {
  const r = matchOnce(p, input);
  return r.kind === "hit" ? r.answerId : null;
};

describe("editDistance", () => {
  it.each([
    ["", "", 0],
    ["abc", "abc", 0],
    ["abc", "abd", 1],
    ["abc", "acb", 1], // transposition
    ["abc", "ab", 1],
    ["kitten", "sitting", 3],
    ["", "abc", 3],
  ])("%s / %s = %i", (a, b, d) => {
    expect(editDistance(a, b)).toBe(d);
  });

  it("stops early past the limit", () => {
    expect(editDistance("aaaaaaaa", "bbbbbbbb", 2)).toBe(3);
    expect(editDistance("a", "abcdef", 2)).toBe(3);
  });
});

describe("allowedEdits", () => {
  it("is 0 up to 4 characters, 1 up to 8, else 2", () => {
    expect([1, 4, 5, 8, 9, 30].map(allowedEdits)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe("matchAnswer: exact", () => {
  it("matches display and aliases after normalizing", () => {
    expect(hit(colors, "Classic Red")).toBe("classic-red");
    expect(hit(colors, "  classic   RED!! ")).toBe("classic-red");
    expect(hit(colors, "red")).toBe("classic-red");
    expect(hit(colors, "Evo Orange")).toBe("evolution-orange");
  });

  it("ignores diacritics and leading articles", () => {
    expect(hit(colors, "Clássic Réd")).toBe("classic-red");
    expect(hit(colors, "The Mariner Blue")).toBe("mariner-blue");
    expect(hit(colors, "a Sunburst Yellow")).toBe("sunburst-yellow");
  });

  it("reports exact hits", () => {
    expect(matchOnce(colors, "red")).toEqual({
      kind: "hit",
      answerId: "classic-red",
      exact: true,
    });
  });
});

describe("matchAnswer: typos", () => {
  it("accepts one edit on 5-8 character strings", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "miata", display: "Miata" },
        { id: "roadster", display: "Roadster" },
      ],
    };
    expect(hit(p, "Maita")).toBe("miata"); // transposition
    expect(hit(p, "Miatta")).toBe("miata");
    expect(hit(p, "Roadstr")).toBe("roadster");
    expect(hit(p, "Raodstr")).toBeNull(); // 2 edits on 8 chars
  });

  it("accepts two edits on 9+ character strings", () => {
    expect(hit(colors, "Marinr Bleu")).toBe("mariner-blue");
    expect(hit(colors, "Sunbrust Yelow")).toBe("sunburst-yellow");
    expect(hit(colors, "Snbrst Yelow")).toBeNull(); // 3 edits
  });

  it("allows no edits on 4 characters or fewer", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "bmw", display: "BMW" },
        { id: "fiat", display: "Fiat" },
      ],
    };
    expect(hit(p, "BWM")).toBeNull();
    expect(hit(p, "Fiet")).toBeNull();
    expect(hit(p, "fiat")).toBe("fiat");
  });

  it("forgives one missing or extra letter between 4 and 5 characters", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "japan", display: "Japan" },
        { id: "redd", display: "Redd" },
        { id: "bmw", display: "BMW" },
      ],
    };
    expect(hit(p, "japn")).toBe("japan");
    expect(hit(p, "Reddz")).toBe("redd");
    expect(hit(p, "rede")).toBeNull(); // same length: still no edits
    expect(hit(p, "bmwx")).toBeNull();
  });
});

describe("matchAnswer: digit rule", () => {
  it("never mixes up numbers", () => {
    expect(hit(codes, "NA6")).toBe("na6");
    expect(hit(codes, "NA8")).toBe("na8");
    expect(hit(codes, "NA7")).toBeNull();
    expect(hit(codes, "1.6L B6")).toBe("b6"); // spacing never matters
    expect(hit(codes, "1.6 L B6")).toBe("b6");
    expect(hit(codes, "1.8 L B6")).toBeNull();
    expect(hit(codes, "1.8 L BQ")).toBe("bp"); // letters may have a typo (7 chars allow 1 edit); digits may not
  });

  it("still allows letter typos around exact digits", () => {
    const p: MatchablePrompt = {
      answers: [{ id: "a", display: "Miata 1990 Edition" }],
    };
    expect(hit(p, "Maita 1990 Editon")).toBe("a");
    expect(hit(p, "Miata 1991 Edition")).toBeNull();
  });
});

describe("matchAnswer: ties and rejects", () => {
  it("rejects a typo that is equally close to two answers", () => {
    // "whue" is 2 edits from both "white" and "blue".
    expect(matchOnce(colors, "Crystal Whue")).toMatchObject({
      kind: "miss",
      reason: "tie",
    });
    expect(hit(colors, "Crystal Blte")).toBe("crystal-blue"); // 1 edit from blue, far from white
  });

  it("needs the winner to beat the runner-up by a full edit", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "x", display: "Abcdefgh" },
        { id: "y", display: "Abcdefgz" },
      ],
    };
    expect(hit(p, "Abcdefgh")).toBe("x");
    expect(hit(p, "Abcdefgq")).toBeNull();
  });

  it("blocks listed wrong answers, exact or fuzzy", () => {
    const p: MatchablePrompt = {
      answers: [{ id: "mazda", display: "Mazda" }],
      rejects: ["Mazdo"],
    };
    expect(matchOnce(p, "Mazdo")).toMatchObject({
      kind: "miss",
      reason: "reject",
    });
    expect(hit(p, "Mazda")).toBe("mazda");
    expect(hit(p, "Mazdu")).toBeNull(); // as close to the reject as to the answer
  });

  it("misses when the closest candidate is a reject", () => {
    const p: MatchablePrompt = {
      answers: [{ id: "a", display: "Northern Lights" }],
      rejects: ["Northern Light Bulbs"],
    };
    expect(matchOnce(p, "Northern Light Bulb")).toMatchObject({
      kind: "miss",
      reason: "reject",
    });
  });
});

describe("matchAnswer: options and limits", () => {
  it("strictSpelling turns off fuzzy matching", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "mars", display: "Mars" },
        { id: "venus", display: "Venus" },
      ],
      strictSpelling: true,
    };
    expect(hit(p, "Venus")).toBe("venus");
    expect(hit(p, "Venas")).toBeNull();
  });

  it("misses inputs over 60 characters, and single ones that aren't an answer", () => {
    const p: MatchablePrompt = {
      answers: [
        { id: "x", display: "X (Twitter)", aliases: ["X"] },
        { id: "long", display: "x".repeat(61) },
      ],
    };
    expect(hit(p, "x")).toBe("x");
    expect(matchOnce(p, "y")).toMatchObject({ kind: "miss", reason: "length" });
    expect(matchOnce(p, " ")).toMatchObject({ kind: "miss", reason: "length" });
    expect(matchOnce(p, "x".repeat(61))).toMatchObject({
      kind: "miss",
      reason: "length",
    });
  });

  it("misses punctuation-only input", () => {
    expect(matchOnce(colors, "?!?!")).toMatchObject({
      kind: "miss",
      reason: "empty",
    });
  });

  it("misses unrelated input and returns its normalized form", () => {
    expect(matchOnce(colors, "Hot Dog!")).toEqual({
      kind: "miss",
      reason: "no-match",
      normalized: "hot dog",
    });
  });

  it("judges the runner-up by its real distance, not a capped one", () => {
    // "red" (alias) is far from the input; it must not create a fake tie.
    expect(hit(colors, "Marinr Bleu")).toBe("mariner-blue");
  });

  it("reuses one index for many inputs", () => {
    const idx = buildIndex(colors);
    expect(matchAnswer(idx, "red")).toMatchObject({ answerId: "classic-red" });
    expect(matchAnswer(idx, "Mariner Blue")).toMatchObject({
      answerId: "mariner-blue",
    });
  });

  it("skips answer strings that normalize to nothing", () => {
    const p: MatchablePrompt = {
      answers: [{ id: "q", display: "???", aliases: ["Question marks"] }],
    };
    expect(hit(p, "question marks")).toBe("q");
  });
});
