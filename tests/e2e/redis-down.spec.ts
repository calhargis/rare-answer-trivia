import { expect, test } from "@playwright/test";

test("with Redis down the game is fully playable and results still show", async ({
  page,
}) => {
  await page.clock.setFixedTime("2027-01-10T12:00:00");
  const day = page.waitForResponse((r) =>
    r.url().includes("/api/demo/day/2027-01-10"),
  );
  const submitted = page.waitForResponse((r) =>
    r.url().endsWith("/api/demo/submit"),
  );
  await page.goto("/demo");

  const res = await day;
  expect(res.status()).toBe(200);
  // Degraded: empty snapshot, short cache.
  expect(res.headers()["cache-control"]).toBe("public, s-maxage=60");
  const puzzle = await res.json();
  expect(puzzle.snapshot).toEqual({ plays: 0, counts: {} });

  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  for (const p of puzzle.prompts) {
    const box = page.getByRole("textbox", { name: "Your answer" });
    await box.fill(p.answers[0].display);
    await box.press("Enter");
    await expect(page.getByTestId("reveal")).toBeVisible();
  }
  await expect(page.getByTestId("total-score")).toBeVisible();
  await expect(page.getByTestId("result-row")).toHaveCount(3);

  // The submit fails quietly and the results stay up.
  expect((await submitted).status()).toBe(200);
  await expect(page.getByTestId("total-score")).toBeVisible();
});

test("with Redis down, submit answers 200 { ok: false }", async ({
  request,
}) => {
  const r = await request.post("/api/demo/submit", {
    data: {
      date: "2027-01-10",
      playerId: "6f1c2b9e-4d3a-4f5b-9c8d-7e6f5a4b3c2d",
      answers: [{ i: 0, input: "x y" }],
    },
  });
  expect(r.status()).toBe(200);
  expect(await r.json()).toEqual({ ok: false, error: "server error" });
});
