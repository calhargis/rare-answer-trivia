/** Redis key builders. Every key starts with its kind, then the game slug. */
export const countsKey = (game: string, date: string) => `c:${game}:${date}`;
export const missesKey = (game: string, date: string) => `m:${game}:${date}`;
export const playerKey = (game: string, date: string, playerId: string) =>
  `p:${game}:${date}:${playerId}`;

/** Seconds a "this player has submitted" marker lives. */
export const PLAYER_TTL_SECONDS = 172_800;
/** Expiry the nightly export sets, in seconds. */
export const COUNTS_TTL_SECONDS = 7 * 86_400;
export const MISSES_TTL_SECONDS = 30 * 86_400;
