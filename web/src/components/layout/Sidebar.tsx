import type { NavItem } from "./nav";
import { NavLink } from "./NavLink";

/** Desktop side navigation for the app and admin shells. */
export function Sidebar({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="Account">
      <ul className="grid gap-0.5">
        {items.map((item) => (
          <li key={item.href}>
            <NavLink
              item={item}
              className="flex min-h-11 items-center gap-3 rounded-btn px-3 text-[15px] font-medium text-muted transition-colors hover:bg-sand hover:text-ink"
              activeClassName="!bg-sand font-semibold !text-ink shadow-[inset_3px_0_0_theme(colors.accent.dark)]"
              countClassName="ml-auto"
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
