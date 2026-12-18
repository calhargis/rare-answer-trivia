/** Host rewrites for optional per-game custom domains (vercel.json; never middleware). */
export type Rewrite = {
  source: string;
  has: { type: "host"; value: string }[];
  destination: string;
};

export function hostRewrites(
  games: { slug: string; domains: string[] }[],
): Rewrite[] {
  const out: Rewrite[] = [];
  for (const g of [...games].sort((a, b) => a.slug.localeCompare(b.slug))) {
    for (const d of [...g.domains].sort()) {
      const has = [{ type: "host" as const, value: d }];
      out.push({ source: "/", has, destination: `/${g.slug}` });
      out.push({
        source: "/:page(about|archive)",
        has,
        destination: `/${g.slug}/:page`,
      });
    }
  }
  return out;
}
