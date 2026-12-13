"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { countText, isActive, type NavItem } from "./nav";

/**
 * A navigation link that marks itself `aria-current="page"` from the URL. Client-side only so
 * layouts (which do not re-render on navigation) stay correct; it ships a few hundred bytes.
 */
export function NavLink({ item, className, activeClassName, countClassName }: { item: NavItem; className: string; activeClassName: string; countClassName?: string }) {
  const on = isActive(item, usePathname());
  return (
    <Link href={item.href} aria-current={on ? "page" : undefined} className={cx(className, on && activeClassName)}>
      <Icon name={item.icon} />
      <span>{item.label}</span>
      {!!item.count && (
        <>
          <span aria-hidden="true" className={cx("grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-dark px-1 text-[11px] font-bold leading-none text-white", countClassName)}>
            {countText(item.count)}
          </span>
          <span className="sr-only">, {item.count} unread</span>
        </>
      )}
    </Link>
  );
}
