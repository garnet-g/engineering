import Link from "next/link";
import { cx } from "@/lib/cx";

export type TabItem = { key: string; label: string; href: string; count?: number };

/** Link tabs (each tab is its own URL). The current tab uses accent dark text and underline. */
export function Tabs({ items, current, label = "Sections" }: { items: TabItem[]; current: string; label?: string }) {
  return (
    <nav aria-label={label} className="no-scrollbar flex min-w-0 max-w-full gap-1 overflow-x-auto border-b border-line">
      {items.map((item) => {
        const on = item.key === current;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium",
              on ? "border-accent-dark font-semibold text-accent-dark" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="inline-flex items-center rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-ink">{item.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
