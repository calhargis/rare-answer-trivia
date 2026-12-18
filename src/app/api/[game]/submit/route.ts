import { serverNow } from "@/lib/clock";
import { getGame } from "@/lib/games.server";
import { getStore } from "@/lib/redis";
import { MAX_BODY_BYTES, planPlay } from "@/lib/submit";

const headers = { "Cache-Control": "no-store" };

/** Errors always answer 200 with { ok: false }: the client ignores them and never blocks results. */
function fail(error: string) {
  return Response.json({ ok: false, error }, { status: 200, headers });
}

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/[game]/submit">,
) {
  try {
    const { game: slug } = await ctx.params;
    const game = getGame(slug);
    if (!game) return fail("unknown game");

    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES)
      return fail("body too large");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return fail("bad json");
    }

    const plan = planPlay(game, body, serverNow());
    if (!plan.ok) return fail(plan.error);
    const { counted } = await getStore().recordPlay(plan.play);
    return Response.json({ ok: true, counted }, { headers });
  } catch (e) {
    console.error(`submit failed: ${(e as Error).message}`);
    return fail("server error");
  }
}
