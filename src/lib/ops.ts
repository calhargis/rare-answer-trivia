/**
 * Operator reports: rejected inputs, tier mix, usage, and the weekly markdown report.
 * Pure functions here; scripts/ops-*.ts do the I/O.
 */
import type { LoadedGame } from "./content";
import { addDays, dateRange } from "./dates";
import type { Snapshot } from "./schema";
import { estimateShare, tierIndexFor } from "./scoring";

/** Target share of answers per tier, common → rare (the plan's 35/25/20/12/8). */
export const TARGET_TIER_MIX = [0.35, 0.25, 0.2, 0.12, 0.08];
export const USAGE_WARN_PERCENT = 60;
export const UPSTASH_FREE_COMMANDS = 500_000;
/** Snapshot reads that miss the CDN, per game per day (plan estimate). */
export const SNAPSHOT_READS_PER_GAME_DAY = 150;

export function lastDays(today: string, days: number): string[] {
  return dateRange(addDays(today, -(days - 1)), today);
}

export type MissRow = {
  promptId: string;
  promptText: string;
  input: string;
  count: number;
};

/** Rejected inputs from misses hashes ({date: {"<i>:<normalized>": n}}), summed and ranked. */
export function rankMisses(
  game: LoadedGame,
  missesByDate: Record<string, Record<string, number>>,
  limit = 50,
): MissRow[] {
  const sums = new Map<string, MissRow>();
  for (const [date, hash] of Object.entries(missesByDate)) {
    const ids = game.schedule[date] ?? [];
    for (const [field, count] of Object.entries(hash)) {
      const sep = field.indexOf(":");
      const i = Number(field.slice(0, sep));
      const input = field.slice(sep + 1);
      const promptId = ids[i];
      if (!promptId || !input) continue;
      const key = `${promptId}\u0000${input}`;
      const row = sums.get(key) ?? {
        promptId,
        promptText: game.prompts.get(promptId)?.text ?? promptId,
        input,
        count: 0,
      };
      row.count += count;
      sums.set(key, row);
    }
  }
  return [...sums.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.promptId.localeCompare(b.promptId) ||
        a.input.localeCompare(b.input),
    )
    .slice(0, limit);
}

/** Share of given answers that landed in each tier, using each day's end-of-day counts. */
export function tierMix(
  game: LoadedGame,
  snapshotsByDate: Record<string, Snapshot>,
): { mix: number[]; answers: number } {
  const buckets = game.config.tiers.map(() => 0);
  let total = 0;
  for (const [date, snap] of Object.entries(snapshotsByDate)) {
    const ids = game.schedule[date] ?? [];
    for (const [field, count] of Object.entries(snap.counts)) {
      const sep = field.indexOf(":");
      const prompt = game.prompts.get(ids[Number(field.slice(0, sep))]);
      const answer = prompt?.answers.find((a) => a.id === field.slice(sep + 1));
      if (!answer) continue;
      const t = tierIndexFor(
        estimateShare(count, snap.plays, answer.pop),
        game.config.tiers,
      );
      buckets[t] += count;
      total += count;
    }
  }
  return { mix: buckets.map((b) => (total ? b / total : 0)), answers: total };
}

/** Upstash commands for a set of days: per play 1 EVAL + SET + plays + answers + misses, plus snapshot reads. */
export function estimateCommands(
  days: { plays: number; answers: number; misses: number }[],
  gameDays: number,
): number {
  const writes = days.reduce(
    (s, d) => s + d.plays * 3 + d.answers + d.misses,
    0,
  );
  return writes + gameDays * SNAPSHOT_READS_PER_GAME_DAY;
}

export type Allowance = {
  name: string;
  used: number;
  limit: number;
  unit: string;
  percentUsed: number;
};

export type UsageReport = {
  vercel: Allowance[] | { error: string };
  upstash: {
    estimatedCommands: number;
    limit: number;
    percentUsed: number;
    note: string;
  };
  warnings: string[];
};

export function usageWarnings(u: Omit<UsageReport, "warnings">): string[] {
  const out: string[] = [];
  if (Array.isArray(u.vercel)) {
    for (const a of u.vercel) {
      if (a.percentUsed >= USAGE_WARN_PERCENT)
        out.push(`Vercel ${a.name} at ${a.percentUsed.toFixed(1)}%`);
    }
  }
  if (u.upstash.percentUsed >= USAGE_WARN_PERCENT) {
    out.push(
      `Upstash commands at about ${u.upstash.percentUsed.toFixed(1)}% (estimate)`,
    );
  }
  return out;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function reportMarkdown(r: {
  date: string;
  runway: { game: string; days: number; low: boolean }[];
  misses: { game: string; rows: MissRow[] }[];
  tiers: { game: string; mix: number[]; answers: number; names: string[] }[];
  usage: UsageReport;
}): string {
  const lines: string[] = [`# Weekly report ${r.date}`, ""];
  lines.push(
    "## Content runway",
    "",
    "| Game | Days scheduled ahead | |",
    "|---|---|---|",
  );
  for (const g of r.runway)
    lines.push(`| ${g.game} | ${g.days} | ${g.low ? "⚠️ under 14" : "ok"} |`);
  lines.push("", "## Usage", "");
  if (Array.isArray(r.usage.vercel)) {
    lines.push("| Vercel | Used | Limit | % |", "|---|---|---|---|");
    for (const a of r.usage.vercel)
      lines.push(
        `| ${a.name} | ${a.used} ${a.unit} | ${a.limit} | ${a.percentUsed.toFixed(2)}% |`,
      );
  } else {
    lines.push(`Vercel usage unavailable: ${r.usage.vercel.error}`);
  }
  const u = r.usage.upstash;
  lines.push(
    "",
    `Upstash: about ${u.estimatedCommands.toLocaleString("en-US")} of ${u.limit.toLocaleString("en-US")} commands this month (${u.percentUsed.toFixed(1)}%). ${u.note}`,
  );
  lines.push(
    "",
    r.usage.warnings.length
      ? `**Warnings:** ${r.usage.warnings.join("; ")}`
      : "No usage above 60%.",
  );
  lines.push("", "## Tier mix (last 7 days)", "");
  for (const t of r.tiers) {
    lines.push(
      `**${t.game}** (${t.answers} answers): ` +
        t.names
          .map(
            (n, i) =>
              `${n} ${pct(t.mix[i])} (target ${pct(TARGET_TIER_MIX[i] ?? 0)})`,
          )
          .join(" · "),
    );
  }
  lines.push("", "## Top rejected inputs (last 7 days)", "");
  for (const m of r.misses) {
    lines.push(`### ${m.game}`, "");
    if (!m.rows.length) {
      lines.push("None.", "");
      continue;
    }
    lines.push("| Count | Prompt | Input |", "|---|---|---|");
    for (const row of m.rows)
      lines.push(
        `| ${row.count} | ${row.promptId}: ${row.promptText} | \`${row.input}\` |`,
      );
    lines.push("");
  }
  lines.push(
    "Triage with the `triage-misses` skill. Act on warnings with the `ops` skill.",
  );
  return lines.join("\n");
}
