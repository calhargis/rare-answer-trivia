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
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap"
      style={{ background: color.bg, color: color.fg }}
    >
      {name}
      <span className="font-normal opacity-90">+{points}</span>
    </span>
  );
}

export function MissBadge({ label = "Miss" }: { label?: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--line)] px-2.5 py-0.5 text-sm font-semibold">
      {label}
    </span>
  );
}
