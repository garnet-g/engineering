import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { cx } from "@/lib/cx";
import type { NavItem } from "./nav";
import { NavLink } from "./NavLink";

const TAB =
  "relative flex min-h-[52px] min-w-16 flex-col items-center justify-center gap-0.5 rounded-btn px-1 text-[11px] font-medium text-muted";
const COUNT = "absolute right-2.5 top-0.5";

/**
 * Phone and tablet tab bar. Up to five items show as tabs; a longer list shows its `tab` items
 * (or the first four) and puts the rest under "More", so every section stays reachable.
 * `className` sets the breakpoint where it hides (md:hidden on public pages, lg:hidden in the app).
 */
export function BottomTabs({ items, className }: { items: NavItem[]; className: string }) {
  if (items.length === 0) return null;
  let tabs = items;
  let more: NavItem[] = [];
  if (items.length > 5) {
    const flagged = items.filter((i) => i.tab).slice(0, 4);
    tabs = flagged.length > 0 ? flagged : items.slice(0, 4);
    more = items.filter((i) => !tabs.includes(i));
  }
  return (
    <nav
      aria-label="Quick links"
      className={cx(
        "fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-white pb-[calc(6px+env(safe-area-inset-bottom))] pt-1",
        className,
      )}
    >
      {tabs.map((item) => (
        <NavLink key={item.href} item={item} className={TAB} activeClassName="!text-accent-dark" countClassName={COUNT} />
      ))}
      {more.length > 0 && (
        <Menu
          label="More"
          placement="up"
          triggerClassName={TAB}
          trigger={
            <>
              <Icon name="more" />
              <span aria-hidden="true">More</span>
            </>
          }
        >
          {more.map((item) => (
            <NavLink key={item.href} item={item} className="" activeClassName="bg-sand font-semibold" countClassName="ml-auto" />
          ))}
        </Menu>
      )}
    </nav>
  );
}
