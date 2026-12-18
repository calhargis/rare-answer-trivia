import { expect, test } from "@playwright/test";

test.describe("GET /api/[game]/day/[date]", () => {
  test("returns the puzzle with CDN cache headers", async ({ request }) => {
    const r = await request.get("/api/demo/day/2027-01-10");
    expect(r.status()).toBe(200);
    expect(r.headers()["cache-control"]).toBe(
      "public, s-maxage=600, stale-while-revalidate=3600",
    );
    const body = await r.json();
    expect(body).toMatchObject({
      game: "demo",
      date: "2027-01-10",
      puzzleNumber: 10,
    });
    expect(body.prompts).toHaveLength(3);
    expect(body.snapshot).toHaveProperty("plays");
  });

  test("allows tomorrow (UTC + 1) but not later, and nothing before launch", async ({
    request,
  }) => {
    expect((await request.get("/api/demo/day/2027-01-11")).status()).toBe(200);
    expect((await request.get("/api/demo/day/2027-01-12")).status()).toBe(404);
    expect((await request.get("/api/demo/day/2026-12-31")).status()).toBe(404);
  });

  test("serves archive days from stored snapshots with a long cache", async ({
    request,
  }) => {
    const r = await request.get("/api/demo/day/2027-01-02");
    expect(r.status()).toBe(200);
    expect(r.headers()["cache-control"]).toMatch(/s-maxage=86400/);
  });

  test("rejects unknown games and bad dates", async ({ request }) => {
    expect((await request.get("/api/nope/day/2027-01-10")).status()).toBe(404);
    expect((await request.get("/api/demo/day/2027-1-10")).status()).toBe(400);
  });
});
