import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameShell } from "@/components/GameShell";
import { TierBadge } from "@/components/TierBadge";
import { clientGame, games, getGame } from "@/lib/games.server";
import { faviconDataUrl } from "@/lib/icon";
import { REPO_URL } from "@/lib/site";
import { tierColors } from "@/lib/theme";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...games().keys()].map((game) => ({ game }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[game]/about">): Promise<Metadata> {
  const g = getGame((await params).game);
  return g
    ? {
        title: { absolute: `About · ${g.config.name}` },
        description: g.config.tagline,
        icons: { icon: faviconDataUrl(g.config.name, g.config.theme) },
      }
    : {};
}

export default async function AboutPage({
  params,
}: PageProps<"/[game]/about">) {
  const g = getGame((await params).game);
  if (!g) notFound();
  const game = clientGame(g.config);
  const colors = tierColors(
    game.theme.accent,
    game.theme.accent2,
    game.theme.bg,
    game.tiers.length,
  );
  const issue = new URL(`${REPO_URL}/issues/new`);
  issue.searchParams.set("title", `[${game.slug}] Missing answer: `);
  issue.searchParams.set("labels", "missing-answer");
  issue.searchParams.set(
    "body",
    `Game: ${game.name}\nDate (YYYY-MM-DD): \nPrompt: \nAnswer that should count: \nSource (optional): \n`,
  );

  return (
    <GameShell game={game}>
      <article className="flex flex-col gap-4">
        <h1 className="px-title text-base text-[var(--accent2)] sm:text-xl">
          About {game.name}
        </h1>
        <p>{game.tagline}</p>
        <h2 className="px-title mt-2 text-xs">Rules</h2>
        <ul className="px-list space-y-2">
          <li>
            Each day everyone gets the same {game.promptsPerDay} prompts, with{" "}
            {game.secondsPerPrompt} seconds for each.
          </li>
          <li>
            Any valid answer counts. Small typos are fine; numbers must be
            exact.
          </li>
          <li>
            The fewer players who gave your answer, the more points it scores.
          </li>
          <li>A new puzzle starts at midnight in your time zone.</li>
        </ul>
        <h2 className="px-title mt-2 text-xs">Tiers</h2>
        <ul className="flex flex-wrap gap-x-2 gap-y-3">
          {game.tiers.map((t, i) => (
            <li key={t.name}>
              <TierBadge name={t.name} points={t.points} color={colors[i]} />
            </li>
          ))}
        </ul>
        <p className="text-xl text-[var(--muted)]">
          Before many people have played, rarity comes from an estimate. As
          plays come in, real answers take over.
        </p>
        <h2 className="px-title mt-2 text-xs">Missing an answer?</h2>
        <p>
          If a real answer was marked wrong,{" "}
          <a href={issue.toString()} className="px-link text-[var(--accent2)]">
            suggest a missing answer
          </a>{" "}
          on GitHub.
        </p>
        <h2 className="px-title mt-2 text-xs">Credits</h2>
        <p>
          {game.disclaimer} No logos, photos or lyrics are used. The code is
          open source on{" "}
          <a href={REPO_URL} className="px-link">
            GitHub
          </a>
          .
        </p>
      </article>
    </GameShell>
  );
}
