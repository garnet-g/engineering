import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

export const CHIP =
  "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors";
const OFF = "border-line bg-white text-ink hover:border-ink";
const ON = "border-ink bg-ink text-white";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { href?: string; active?: boolean; children: ReactNode };

/** Filter chip: a link (aria-current when active) or a toggle button (aria-pressed). */
export function Chip({ href, active = false, children, className, type, ...rest }: Props) {
  const cls = cx(CHIP, active ? ON : OFF, className);
  if (href !== undefined) {
    return (
      <Link href={href} aria-current={active ? "true" : undefined} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} aria-pressed={active} className={cls} {...rest}>
      {children}
    </button>
  );
}

/** A non-interactive skill tag. */
export function SkillTag({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <span className={cx("inline-flex items-center rounded-full border border-line px-3 py-1 text-sm", muted && "text-muted")}>{children}</span>;
}
