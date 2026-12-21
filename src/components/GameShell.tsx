import Link from "next/link";
import type { ClientGame } from "@/lib/games.server";
import { FONT_STACKS, themeVars } from "@/lib/theme";

/** Themed frame for every game page: CSS variables, header, disclaimer footer. */
export function GameShell({
  game,
  children,
}: {
  game: ClientGame;
  children: React.ReactNode;
}) {
  return (
    <div
      className="px-page min-h-svh text-[var(--fg)]"
      style={{
        ...(themeVars(game.theme) as React.CSSProperties),
        // The pixel body font, then the game's own stack as the fallback.
        fontFamily: `var(--font-vt323), ${FONT_STACKS[game.theme.font]}`,
      }}
    >
      <div className="mx-auto flex min-h-svh max-w-xl flex-col px-4 pt-4 pb-8">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
          <Link
            href={`/${game.slug}`}
            className="px-title text-base text-[var(--fg)] sm:text-xl"
          >
            {game.name}
          </Link>
          <nav
            className="px-label flex gap-4"
            aria-label={`${game.name} pages`}
          >
            <Link href={`/${game.slug}/archive`} className="px-link py-2">
              Archive
            </Link>
            <Link href={`/${game.slug}/about`} className="px-link py-2">
              About
            </Link>
          </nav>
        </header>
        <div className="px-rule" aria-hidden="true" />
        <main className="flex-1 pt-4">{children}</main>
        <footer className="mt-10 text-xl text-[var(--muted)]">
          <div className="px-rule mb-3" aria-hidden="true" />
          <p>{game.disclaimer}</p>
          <p className="mt-1">
            <Link href="/" className="px-link">
              More games
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
