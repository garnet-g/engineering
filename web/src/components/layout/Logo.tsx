import Link from "next/link";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";

/** Logo mark and name linking home. `nameClassName` hides the name at some widths. */
export function Logo({ className, nameClassName }: { className?: string; nameClassName?: string }) {
  return (
    <Link
      href={href("home.index")}
      aria-label="Engineers Co home"
      className={cx("flex min-h-11 min-w-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-btn font-heading text-xl font-extrabold tracking-[-0.03em]", className)}
    >
      <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true" className="shrink-0">
        <rect width="32" height="32" rx="9" fill="#e4581b" />
        <path d="M11 9v14M11 9h12M11 16h8M11 23h12" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
      <span className={nameClassName}>Engineers Co</span>
    </Link>
  );
}
