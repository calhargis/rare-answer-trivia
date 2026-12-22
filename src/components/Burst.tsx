/**
 * Pixel sparks around a reveal. `level` runs from 0 (most common tier: a
 * small puff) to 1 (rarest tier: a big burst of confetti). CSS moves them
 * with transform and opacity only, and not at all with reduced motion.
 */
export function Burst({ level }: { level: number }) {
  const n = Math.round(6 + level * 22);
  const reach = 28 + level * 64;
  const colors = ["var(--accent2)", "var(--fg)", "var(--accent)"];
  return (
    <span className="px-burst" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        // Evenly spread, with a fixed wobble so no two bursts need a random.
        const a = (i / n) * Math.PI * 2 + (i % 3) * 0.3;
        const d = reach * (0.55 + ((i * 7) % 10) / 22);
        return (
          <i
            key={i}
            style={
              {
                "--dx": `${Math.round((Math.cos(a) * d) / 4) * 4}px`,
                "--dy": `${Math.round((Math.sin(a) * d * 0.7 - level * 16) / 4) * 4}px`,
                "--ms": `${450 + level * 400 + (i % 4) * 40}ms`,
                background: level < 0.2 ? "var(--muted)" : colors[i % 3],
                width: i % 3 === 0 && level > 0.4 ? 8 : 4,
                height: i % 3 === 0 && level > 0.4 ? 8 : 4,
              } as React.CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
