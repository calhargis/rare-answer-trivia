import { z } from "zod";

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export const isoDate = z
  .string()
  .regex(ISO_DATE, "must be YYYY-MM-DD")
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) &&
      new Date(`${s}T00:00:00Z`).toISOString().startsWith(s),
    {
      message: "must be a real calendar date",
    },
  );

export const tierSchema = z.object({
  name: z.string().min(1).max(24),
  points: z.number().int().min(0).max(100),
  maxShare: z.number().gt(0).max(1),
});

export const MOTIFS = ["road", "stage"] as const;

export const gameConfigSchema = z
  .object({
    slug: z
      .string()
      .regex(SLUG, "lowercase letters, digits and single hyphens"),
    name: z.string().min(1).max(40),
    tagline: z.string().min(1).max(120),
    disclaimer: z.string().min(10).max(200),
    launchDate: isoDate,
    promptsPerDay: z.number().int().min(1).max(12),
    secondsPerPrompt: z.number().int().min(5).max(120),
    reuseCooldownDays: z.number().int().min(0).max(365),
    /** From this date on, only open prompts with at least this many answers may be scheduled. */
    openPrompts: z
      .object({ minAnswers: z.number().int().min(30).max(500), from: isoDate })
      .optional(),
    tiers: z.array(tierSchema).min(2).max(8),
    progress: z.object({
      unit: z.string().min(1).max(16),
      perPoint: z.number().positive(),
      label: z.string().min(1).max(60),
    }),
    theme: z.object({
      bg: z.string().regex(HEX),
      fg: z.string().regex(HEX),
      accent: z.string().regex(HEX),
      accent2: z.string().regex(HEX),
      font: z.enum(["system", "serif", "mono"]),
      motif: z.enum(MOTIFS),
    }),
    domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)).default([]),
  })
  .superRefine((g, ctx) => {
    for (let i = 1; i < g.tiers.length; i++) {
      if (!(g.tiers[i].maxShare < g.tiers[i - 1].maxShare)) {
        ctx.addIssue({
          code: "custom",
          path: ["tiers", i, "maxShare"],
          message: "tier maxShare must strictly decrease",
        });
      }
      if (!(g.tiers[i].points > g.tiers[i - 1].points)) {
        ctx.addIssue({
          code: "custom",
          path: ["tiers", i, "points"],
          message: "tier points must strictly increase",
        });
      }
    }
    if (g.tiers[0]?.maxShare !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["tiers", 0, "maxShare"],
        message: "the first tier must have maxShare 1.0",
      });
    }
    for (const field of ["slug", "name"] as const) {
      if (g[field].toLowerCase().includes("krillion")) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "must not use the word “Krillion”",
        });
      }
    }
  });

export const answerSchema = z.object({
  id: z.string().regex(SLUG),
  display: z.string().min(1).max(60),
  aliases: z.array(z.string().min(1).max(60)).default([]),
  pop: z.number().int().min(1).max(5),
  note: z.string().max(120).optional(),
  verify: z.boolean().optional(),
});

export const promptSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+-\d{4}$/, "like mx-0007"),
  text: z.string().min(5).max(120),
  tags: z.array(z.string().regex(SLUG)).min(1),
  answers: z.array(answerSchema).min(1),
  smallSet: z.boolean().optional(),
  strictSpelling: z.boolean().optional(),
  loose: z.boolean().optional(),
  /** Kept for the days that used it; never scheduled again. */
  retired: z.boolean().optional(),
  rejects: z.array(z.string().min(1).max(60)).optional(),
  draft: z.boolean().optional(),
});

export const scheduleSchema = z.record(isoDate, z.array(z.string()));

export const snapshotSchema = z.object({
  plays: z.number().int().min(0),
  counts: z.record(z.string(), z.number().int().min(0)),
});

export type GameConfig = z.infer<typeof gameConfigSchema>;
export type Tier = z.infer<typeof tierSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Prompt = z.infer<typeof promptSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;

/** A prompt as the client receives it for one day. */
export type DayPrompt = Pick<
  Prompt,
  | "id"
  | "text"
  | "answers"
  | "smallSet"
  | "strictSpelling"
  | "loose"
  | "rejects"
>;

export type DayPuzzle = {
  game: string;
  date: string;
  puzzleNumber: number;
  prompts: DayPrompt[];
  snapshot: Snapshot;
  generatedAt: string;
};

/** Body of POST /api/[game]/submit. */
export const submitSchema = z.object({
  date: isoDate,
  playerId: z.uuid({ version: "v4" }),
  answers: z
    .array(
      z.object({
        i: z.number().int().min(0).max(11),
        input: z.string().max(200),
      }),
    )
    .max(12),
});
export type SubmitBody = z.infer<typeof submitSchema>;
