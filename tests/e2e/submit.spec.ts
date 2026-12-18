import { expect, test } from "@playwright/test";

const PLAYER = "6f1c2b9e-4d3a-4f5b-9c8d-7e6f5a4b3c2d";

test.describe("POST /api/[game]/submit", () => {
  test("counts a player once per day, and the next snapshot shows it", async ({
    request,
  }) => {
    const playerId = crypto.randomUUID(); // one server serves every project: a new player each run
    const before = await (await request.get("/api/demo/day/2027-01-11")).json();
    const first = before.prompts[0].answers[0];
    const body = {
      date: "2027-01-11",
      playerId,
      answers: [
        { i: 0, input: first.display },
        { i: 1, input: "zzzz nope" },
      ],
    };

    const r1 = await request.post("/api/demo/submit", { data: body });
    expect(r1.status()).toBe(200);
    expect(r1.headers()["cache-control"]).toBe("no-store");
    expect(await r1.json()).toEqual({ ok: true, counted: true });

    const r2 = await request.post("/api/demo/submit", { data: body });
    expect(await r2.json()).toEqual({ ok: true, counted: false });

    const after = await (await request.get("/api/demo/day/2027-01-11")).json();
    expect(after.snapshot.plays).toBe(before.snapshot.plays + 1);
    expect(after.snapshot.counts[`0:${first.id}`]).toBe(
      (before.snapshot.counts[`0:${first.id}`] ?? 0) + 1,
    );
  });

  test("answers 200 { ok: false } on every error", async ({ request }) => {
    const bad = async (path: string, data: unknown) => {
      const r = await request.post(
        path,
        typeof data === "string"
          ? {
              data: Buffer.from(data),
              headers: { "content-type": "application/json" },
            }
          : { data },
      );
      expect(r.status()).toBe(200);
      return (await r.json()) as { ok: boolean; error: string };
    };
    expect(await bad("/api/nope/submit", {})).toMatchObject({
      ok: false,
      error: "unknown game",
    });
    expect(await bad("/api/demo/submit", "{not json")).toMatchObject({
      ok: false,
      error: "bad json",
    });
    expect(await bad("/api/demo/submit", { date: "2027-01-10" })).toMatchObject(
      { ok: false, error: "bad body" },
    );
    expect(
      await bad("/api/demo/submit", {
        date: "2027-01-05",
        playerId: PLAYER,
        answers: [],
      }),
    ).toMatchObject({
      ok: false,
      error: "date out of range",
    });
    expect(await bad("/api/demo/submit", "x".repeat(5000))).toMatchObject({
      ok: false,
      error: "body too large",
    });
  });
});
