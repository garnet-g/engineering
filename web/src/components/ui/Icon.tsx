import { cx } from "@/lib/cx";

export const ICONS = [
  "search", "pin", "heart", "shield", "msg", "user", "users", "clock", "brief", "back", "next", "down",
  "flag", "home", "grid", "bell", "file", "settings", "building", "list", "check", "x", "plus", "upload",
  "info", "alert", "logout", "more", "inbox",
  "c-civil", "c-elec", "c-mech", "c-soft", "c-mine", "c-chem", "c-water", "c-sur",
] as const;

export type IconName = (typeof ICONS)[number];

/** A decorative icon from public/sprite.svg. Label the control that holds it, not the icon. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const id = name.startsWith("c-") ? name : `i-${name}`;
  return (
    <svg className={cx("icon", className)} aria-hidden="true" focusable="false">
      <use href={`/sprite.svg#${id}`} />
    </svg>
  );
}
