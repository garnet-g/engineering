import type { CSSProperties } from "react";
import { cx } from "@/lib/cx";

const TILE_COLOURS: readonly (readonly [string, string])[] = [
  ["#e4581b", "#f2a65a"],
  ["#0f5b5c", "#3fa796"],
  ["#3b3a8f", "#7b79d8"],
  ["#8a5a14", "#d9a441"],
  ["#7a1f3d", "#d4577c"],
  ["#17608f", "#58b4e0"],
  ["#b8890a", "#f0cf5c"],
  ["#2c4a3e", "#6fa88e"],
];

/** Stable colour pair for a company name (same rule as the Flask `tile` filter). */
export function tileColours(name: string): readonly [string, string] {
  let sum = 0;
  for (const ch of name) sum += ch.codePointAt(0) ?? 0;
  return TILE_COLOURS[sum % TILE_COLOURS.length]!;
}

export function tileStyle(name: string): CSSProperties {
  const [c1, c2] = tileColours(name);
  return { "--c1": c1, "--c2": c2 } as CSSProperties;
}

const VARIANTS = {
  /** 48px square logo. */
  logo: "grid h-12 w-12 shrink-0 place-items-center rounded-btn text-[22px]",
  /** 4:3 card thumbnail with a large initial bottom-left. */
  thumb: "block aspect-[4/3] rounded-card",
  /** Job detail banner. */
  banner: "tile-lg block h-[170px] rounded-card md:h-[260px] md:rounded-[28px]",
} as const;

/** Blueprint-grid gradient tile with the company initial (no stock photos). Decorative. */
export function CompanyTile({ name, variant = "logo", className }: { name: string; variant?: keyof typeof VARIANTS; className?: string }) {
  const initial = (Array.from(name.trim())[0] ?? "?").toUpperCase();
  return (
    <span aria-hidden="true" style={tileStyle(name)} className={cx("tile font-heading font-extrabold", VARIANTS[variant], className)}>
      {variant === "logo" ? (
        initial
      ) : (
        <span
          className={cx(
            "absolute leading-none tracking-[-0.05em] text-white/90",
            variant === "thumb" ? "bottom-2 left-[18px] text-[76px]" : "bottom-1.5 left-6 text-[110px] md:bottom-2.5 md:left-9 md:text-[160px]",
          )}
        >
          {initial}
        </span>
      )}
    </span>
  );
}
