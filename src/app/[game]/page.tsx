import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Game } from "@/components/Game";
import { GameShell } from "@/components/GameShell";
import { clientGame, games, getGame } from "@/lib/games.server";
import { faviconDataUrl } from "@/lib/icon";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...games().keys()].map((game) => ({ game }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[game]">): Promise<Metadata> {
  const g = getGame((await params).game);
  if (!g) return {};
  return {
    title: { absolute: g.config.name },
    description: g.config.tagline,
    openGraph: { title: g.config.name, description: g.config.tagline },
    icons: { icon: faviconDataUrl(g.config.name, g.config.theme) },
  };
}

export async function generateViewport({
  params,
}: PageProps<"/[game]">): Promise<Viewport> {
  const g = getGame((await params).game);
  return g ? { themeColor: g.config.theme.bg } : {};
}

export default async function GamePage({ params }: PageProps<"/[game]">) {
  const g = getGame((await params).game);
  if (!g) notFound();
  const game = clientGame(g.config);
  return (
    <GameShell game={game}>
      <p className="mb-2 text-[var(--muted)]">{game.tagline}</p>
      <Game game={game} />
    </GameShell>
  );
}
