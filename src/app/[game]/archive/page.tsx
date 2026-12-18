import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive } from "@/components/Archive";
import { GameShell } from "@/components/GameShell";
import { clientGame, games, getGame } from "@/lib/games.server";
import { faviconDataUrl } from "@/lib/icon";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...games().keys()].map((game) => ({ game }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[game]/archive">): Promise<Metadata> {
  const g = getGame((await params).game);
  return g
    ? {
        title: { absolute: `Archive · ${g.config.name}` },
        description: g.config.tagline,
        icons: { icon: faviconDataUrl(g.config.name, g.config.theme) },
      }
    : {};
}

export default async function ArchivePage({
  params,
}: PageProps<"/[game]/archive">) {
  const g = getGame((await params).game);
  if (!g) notFound();
  // Only dates go to the client, never prompts.
  const dates = Object.keys(g.schedule).sort();
  return (
    <GameShell game={clientGame(g.config)}>
      <Archive game={clientGame(g.config)} dates={dates} />
    </GameShell>
  );
}
