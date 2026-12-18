import Link from "next/link";
import { games } from "@/lib/games.server";
import { SITE } from "@/lib/site";
import { textOn } from "@/lib/theme";

export default function Home() {
  const list = [...games().values()].map((g) => g.config);
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-6 p-6">
      <header>
        <h1 className="text-3xl font-bold">{SITE.name}</h1>
        <p className="mt-1 text-neutral-600">{SITE.tagline}</p>
      </header>
      {list.length === 0 ? (
        <p>Hello. The first games are on the way.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((g) => (
            <li
              key={g.slug}
              className="rounded-2xl p-5"
              style={{ background: g.theme.bg, color: g.theme.fg }}
              data-testid="game-card"
            >
              <h2 className="text-2xl font-black">{g.name}</h2>
              <p className="mt-1 opacity-90">{g.tagline}</p>
              <Link
                href={`/${g.slug}`}
                className="mt-4 inline-block rounded-lg px-5 py-2 font-bold"
                style={{
                  background: g.theme.accent,
                  color: textOn(g.theme.accent),
                }}
                aria-label={`Play ${g.name}`}
              >
                Play
              </Link>
            </li>
          ))}
        </ul>
      )}
      <footer className="mt-auto text-sm text-neutral-600">
        Unofficial fan games. Not affiliated with any brand, artist or company.
      </footer>
    </main>
  );
}
