import { expect, test } from "@playwright/test";

test("home page lists the games", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Rare-answer trivia",
  );
  await expect(page.getByTestId("game-card")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Play Demo Dash" }),
  ).toHaveAttribute("href", "/demo");
});

test("about page shows rules, tiers, disclaimer and the missing-answer link", async ({
  page,
}) => {
  await page.goto("/demo/about");
  await expect(
    page.getByRole("heading", { name: "About Demo Dash" }),
  ).toBeVisible();
  await expect(page.getByText("Unicorn")).toBeVisible();
  await expect(
    page.getByText("Test fixture. Not a real game.").first(),
  ).toBeVisible();
  const link = page.getByRole("link", { name: "suggest a missing answer" });
  await expect(link).toHaveAttribute(
    "href",
    /github\.com\/calhargis\/rare-answer-trivia\/issues\/new/,
  );
});

test("unknown games are 404", async ({ page }) => {
  expect((await page.goto("/nope"))?.status()).toBe(404);
});
