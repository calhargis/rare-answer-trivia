import { serverNow } from "@/lib/clock";
import { loadSnapshot } from "@/lib/content";
import { buildPuzzle, checkDay, isArchived } from "@/lib/day";
import { getGame } from "@/lib/games.server";
import { getStore } from "@/lib/redis";
import { EMPTY_SNAPSHOT } from "@/lib/scoring";

const CACHE_OK = "public, s-maxage=600, stale-while-revalidate=3600";
const CACHE_DEGRADED = "public, s-maxage=60";
const CACHE_ARCHIVE = "public, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/[game]/day/[date]">,
) {
  const { game: slug, date } = await ctx.params;
  const game = getGame(slug);
  if (!game) return Response.json({ error: "unknown game" }, { status: 404 });

  const now = serverNow();
  const day = checkDay(game, date, now);
  if (!day.ok)
    return Response.json({ error: day.error }, { status: day.status });

  if (isArchived(date, now)) {
    const snapshot = loadSnapshot(game, date) ?? EMPTY_SNAPSHOT;
    return Response.json(buildPuzzle(game, date, day.ids, snapshot, now), {
      headers: { "Cache-Control": CACHE_ARCHIVE },
    });
  }

  let snapshot = EMPTY_SNAPSHOT;
  let cache = CACHE_OK;
  try {
    snapshot = await getStore().snapshot(slug, date);
  } catch (e) {
    console.error(`snapshot ${slug} ${date} failed: ${(e as Error).message}`);
    cache = CACHE_DEGRADED;
  }
  return Response.json(buildPuzzle(game, date, day.ids, snapshot, now), {
    headers: { "Cache-Control": cache },
  });
}
