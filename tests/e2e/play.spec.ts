import { expect, test, type Page } from "@playwright/test";
import { buildIndex, matchAnswer } from "../../src/lib/match";
import type { DayPuzzle } from "../../src/lib/schema";
import { scoreAnswer } from "../../src/lib/scoring";
import { TIERS_FROM_FIXTURE } from "./fixture";

/** Player's local time (America/Denver) on puzzle day 10. */
const LOCAL_NOON = "2027-01-10T12:00:00";

async function openGame(page: Page) {
  await page.clock.setFixedTime(LOCAL_NOON);
  const puzzleResponse = page.waitForResponse((r) =>
    r.url().includes("/api/demo/day/2027-01-10"),
  );
  await page.goto("/demo");
  const puzzle = (await (await puzzleResponse).json()) as DayPuzzle;
  // First visit: How to Play opens by itself.
  await expect(page.getByRole("dialog", { name: "How to play" })).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();
  return puzzle;
}

/** One scripted answer per prompt: an exact answer, a typo, a wrong answer. */
function script(puzzle: DayPuzzle): string[] {
  return puzzle.prompts.map((p, i) => {
    const sorted = [...p.answers].sort((a, b) => b.pop - a.pop);
    if (i === 0) return sorted[0].display; // rarest answer, exact
    if (i === 1) {
      const long =
        p.answers.find((a) => a.display.length >= 6 && !/\d/.test(a.display)) ??
        p.answers[0];
      return long.display.slice(0, -1); // one letter short: a 1-edit typo
    }
    return "Definitely not an answer";
  });
}

function expectedScore(puzzle: DayPuzzle, inputs: string[]): number {
  return inputs.reduce((sum, input, i) => {
    const r = matchAnswer(buildIndex(puzzle.prompts[i]), input);
    if (r.kind !== "hit") return sum;
    return (
      sum +
      scoreAnswer(
        puzzle.prompts[i],
        i,
        r.answerId,
        puzzle.snapshot,
        TIERS_FROM_FIXTURE,
      ).points
    );
  }, 0);
}

test("plays a full game and scores it right", async ({ page }) => {
  const puzzle = await openGame(page);
  const inputs = script(puzzle);
  const want = expectedScore(puzzle, inputs);
  expect(want).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Start" }).click();
  const submits: string[] = [];
  page.on(
    "request",
    (r) =>
      r.url().endsWith("/api/demo/submit") && submits.push(r.postData() ?? ""),
  );

  for (let i = 0; i < inputs.length; i++) {
    await expect(page.getByTestId("prompt-text")).toHaveText(
      puzzle.prompts[i].text,
    );
    const box = page.getByRole("textbox", { name: "Your answer" });
    await expect(box).toBeFocused();
    await box.fill(inputs[i]);
    await box.press("Enter");
    await expect(page.getByTestId("reveal")).toBeVisible();
  }

  await expect(page.getByTestId("total-score")).toHaveText(String(want), {
    timeout: 5000,
  });
  await expect(page.getByTestId("result-row")).toHaveCount(3);
  await expect(page.getByText(/isn’t on the list|Miss/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(page.getByText("Streak: 1 day")).toBeVisible();
  await expect.poll(() => submits.length).toBe(1);
  expect(JSON.parse(submits[0])).toMatchObject({
    date: "2027-01-10",
    answers: [{ i: 0 }, { i: 1 }, { i: 2 }],
  });

  // A replay on the same day shows the saved results and can't be played again.
  await page.reload();
  await expect(page.getByTestId("total-score")).toHaveText(String(want));
  await expect(page.getByRole("button", { name: "Start" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "How to play" })).toBeHidden();
});

test("a timeout scores a miss", async ({ page }) => {
  await page.clock.install({ time: LOCAL_NOON });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByTestId("prompt-text")).toBeVisible();
  await page.clock.runFor(21_000);
  await expect(
    page.getByTestId("reveal").getByText("Out of time"),
  ).toBeVisible();
});

test("share text has squares and no answers", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const puzzle = await openGame(page);
  await page.getByRole("button", { name: "Start" }).click();
  for (const input of script(puzzle)) {
    const box = page.getByRole("textbox", { name: "Your answer" });
    await box.fill(input);
    await box.press("Enter");
    await expect(page.getByTestId("reveal")).toBeVisible();
  }
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByText("Copied to clipboard")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Demo Dash #10 · [\d,]+ ft\n[🟦🟩🟨🟧🟥⬛]{3}\nhttp/u);
  for (const p of puzzle.prompts)
    for (const a of p.answers) expect(text).not.toContain(a.display);
});

test("archive lists past days and plays one without submitting", async ({
  page,
}) => {
  await page.clock.setFixedTime(LOCAL_NOON);
  await page.goto("/demo/archive");
  await expect(
    page.getByRole("heading", { name: "Past puzzles" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /#9/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /#10/ })).toHaveCount(0);
  let submitted = false;
  page.on("request", (r) => r.url().includes("/submit") && (submitted = true));
  await page.getByRole("button", { name: /#1\b/ }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  for (let i = 0; i < 3; i++) {
    const box = page.getByRole("textbox", { name: "Your answer" });
    await box.fill("zzz nothing");
    await box.press("Enter");
    await expect(page.getByTestId("reveal")).toBeVisible();
  }
  await expect(page.getByTestId("total-score")).toHaveText("0");
  await expect(
    page.getByRole("heading", { name: "Demo Dash #1 · archive" }),
  ).toBeVisible();
  expect(submitted).toBe(false);
});

test("before launch the game says when the first puzzle arrives", async ({
  page,
}) => {
  await page.clock.setFixedTime("2026-12-20T12:00:00");
  await page.goto("/demo");
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByTestId("before-launch")).toHaveText(/January 1, 2027/);
  await expect(page.getByRole("button", { name: "Start" })).toHaveCount(0);
});
