import Link from "next/link";
import { games } from "@/lib/games.server";
import { SITE } from "@/lib/site";
import { themeVars } from "@/lib/theme";
import { Scene } from "@/components/scene/Scene";

export default function Home() {
  const list = [...games().values()].map((g) => g.config);
  return (
    <div className="px-page min-h-svh">
      <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-8 p-5">
        <header className="pt-4">
          <h1 className="px-title text-base text-[var(--accent)] sm:text-2xl">
            {SITE.name}
          </h1>
          <p className="px-cursor mt-3 text-[var(--muted)]">{SITE.tagline}</p>
          <div className="px-rule mt-4" aria-hidden="true" />
        </header>
        {list.length === 0 ? (
          <p>Hello. The first games are on the way.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {list.map((g) => (
              <li
                key={g.slug}
                className="px-box flex flex-col items-start gap-3 p-5"
                style={{
                  ...(themeVars(g.theme) as React.CSSProperties),
                  background: g.theme.bg,
                  color: g.theme.fg,
                }}
                data-testid="game-card"
              >
                <div className="w-full">
                  <Scene motif={g.theme.motif} theme={g.theme} size="mini" />
                </div>
                <h2 className="px-title text-sm sm:text-lg">{g.name}</h2>
                <p>{g.tagline}</p>
                <Link
                  href={`/${g.slug}`}
                  className="px-btn mt-1"
                  aria-label={`Play ${g.name}`}
                >
                  Play
                </Link>
              </li>
            ))}
          </ul>
        )}
        <footer className="mt-auto text-xl text-[var(--muted)]">
          Unofficial fan games. Not affiliated with any brand, artist or
          company.
        </footer>
      </main>
    </div>
  );
}
