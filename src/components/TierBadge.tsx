import type { TierColor } from "@/lib/theme";

export function TierBadge({
  name,
  points,
  color,
}: {
  name: string;
  points: number;
  color: TierColor;
}) {
  return (
    <span className="px-chip" style={{ background: color.bg, color: color.fg }}>
      {name}
      <span>+{points}</span>
    </span>
  );
}

export function MissBadge({ label = "Miss" }: { label?: string }) {
  return (
    <span className="px-chip bg-[var(--bg)] text-[var(--fg)]">{label}</span>
  );
}
