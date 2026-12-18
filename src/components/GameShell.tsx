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
      className="min-h-svh bg-[var(--bg)] text-[var(--fg)]"
      style={{
        ...(themeVars(game.theme) as React.CSSProperties),
        fontFamily: FONT_STACKS[game.theme.font],
      }}
    >
      <div className="mx-auto flex min-h-svh max-w-xl flex-col px-4 pt-4 pb-8">
        <header className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] pb-3">
          <Link
            href={`/${game.slug}`}
            className="text-2xl font-black tracking-tight"
          >
            {game.name}
          </Link>
          <nav className="flex gap-4 text-sm" aria-label={`${game.name} pages`}>
            <Link
              href={`/${game.slug}/archive`}
              className="underline-offset-4 hover:underline"
            >
              Archive
            </Link>
            <Link
              href={`/${game.slug}/about`}
              className="underline-offset-4 hover:underline"
            >
              About
            </Link>
          </nav>
        </header>
        <main className="flex-1 pt-4">{children}</main>
        <footer className="mt-10 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
          <p>{game.disclaimer}</p>
          <p className="mt-1">
            <Link href="/" className="underline underline-offset-2">
              More games
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
