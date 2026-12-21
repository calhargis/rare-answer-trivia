---
name: write-prompts
description: Write or extend trivia prompts for a game in games/<slug>/prompts/ — open categories with complete answer lists, honest pop values, aliases, and the content rules (no lyrics, no private lives). Use when adding a game's content, filling a prompt pool, or fixing an answer list.
---

# Writing prompts

A prompt is one file, `games/<slug>/prompts/<id>.json`. The file name is the id.
Ids are `<prefix>-NNNN` (four digits), for example `mx-0007`.

```json
{
  "id": "mx-0007",
  "text": "Name a factory Miata paint color",
  "tags": ["colors", "all-gens"],
  "answers": [
    {
      "id": "classic-red",
      "display": "Classic Red",
      "aliases": ["red"],
      "pop": 1
    },
    {
      "id": "mariner-blue",
      "display": "Mariner Blue",
      "aliases": [],
      "pop": 3
    },
    {
      "id": "evolution-orange",
      "display": "Evolution Orange",
      "aliases": ["evo orange"],
      "pop": 5,
      "note": "NB, 1999–2000"
    }
  ]
}
```

Optional prompt fields: `"smallSet": true` (the whole valid set is small; list every
member), `"strictSpelling": true` (near-misses are different answers, e.g. chassis
codes), `"rejects": ["…"]` (common wrong answers to block even when close),
`"draft": true` (not ready; can't be scheduled).

## Rules

1. **Open categories.** "Name a …" with many valid answers. No yes/no, no
   single-answer questions. Prompt text ≤ 120 characters, plain and short.
2. **List answers exhaustively.** Go category by category (by year, by album, by
   generation, by market) until you run out. Aim for 40+ answers. A prompt needs
   at least 30 answers unless the true set is small; then set `smallSet` and list
   every valid answer.
3. **Every answer** has `id` (lowercase-hyphen slug, unique in the prompt),
   `display` (the canonical spelling), `aliases` (common spellings, nicknames,
   abbreviations; never another answer's name), and an honest `pop`: the share
   of players you expect to GIVE this answer (not to know it):
   1 = almost everyone says it (~30%), 2 = common (~12%), 3 = known to fans (~4%),
   4 = deep (~1%), 5 = superfan deep cut (~0.3%).
4. **Matching is forgiving**: case, accents, punctuation and one leading
   "the/a/an" are ignored, `&` reads as "and" and `+` as "plus", and small typos
   are accepted (none on strings of 4 characters or fewer). So don't add aliases that
   differ only by case, punctuation or one typo. Do add real variants
   ("Mk1", "NA", "first gen"). Digits must match exactly, so add both
   "1.6" and "1.6L"-style variants only when people really write both. Two entries
   in one prompt may not normalize to the same string (an error across two
   answers; only a warning when an alias repeats its own answer, so delete it).
5. **Check facts.** Leave out any answer you are not sure is correct. A missing
   answer is fixed by the weekly triage; a wrong answer is worse. Use
   `"verify": true` only on an answer you believe is right but must confirm; a
   prompt with any `verify` answer can't be scheduled.
6. **Superfan pass.** Reread each prompt as a superfan and add the 5 answers a
   superfan would be proudest of. Those are the 100-point answers.
7. **Tags.** `tags[0]` is the primary tag (the topic family). The scheduler never
   puts two prompts with the same primary tag on one day, so spread prompts over
   many primary tags. Extra tags are free-form.
8. **Easy prompts.** A prompt is "easy" when its answers' mean `pop` is under 2.5.
   The scheduler puts exactly 2 easy prompts on every day (when a day has 2 or
   more prompts), so the easy share you need is about 2 ÷ `promptsPerDay`:
   29% at 7 a day, 40% at 5, 100% at 2. Easy prompts are broad categories where
   many answers are common; long deep lists (40+ answers) are usually not easy,
   and that is fine — not every prompt needs to be easy.
9. **Never** write lyrics (not in prompts, answers, aliases or notes; song and
   album titles are fine), prompts about real people's private lives, deaths,
   health, relationships, family or legal matters, or anything mocking or
   defamatory. Keep fandom prompts kind.

## Check your work

```bash
pnpm content:stats <slug>               # pop mix, easy share, answers per prompt
pnpm content:schedule <slug> --days 30  # all or nothing; exit 2 if a day can't be filled
pnpm content:validate <slug>
```

Schedule before you validate: validate fails when fewer than 14 days are
scheduled from today (or from the launch date, if it is within 14 days). If
scheduling fails ("found 7/7 prompts, 1/2 easy"), add easy prompts or prompts with
new primary tags. Fix every validate error.
