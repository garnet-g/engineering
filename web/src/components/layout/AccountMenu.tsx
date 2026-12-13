"use client";

import Link from "next/link";
import type { Role } from "@/contracts/auth";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { logoutAction } from "@/features/auth/actions";
import { href, roleDashboard } from "@/lib/routes";

type Props = { name: string; role: Role; avatarUrl: string | null; align?: "start" | "end" };

/**
 * Avatar button and account menu. The button's only accessible name is "Account menu" (the
 * avatar is decorative); the user's name is the first line inside. Logout is a Server Action form (POST).
 */
export function AccountMenu({ name, role, avatarUrl, align = "end" }: Props) {
  const settings =
    role === "engineer" ? href("profiles.settings", { tab: "account" }) : role === "employer" ? href("employers.settings", { tab: "account" }) : null;
  return (
    <Menu
      label="Account menu"
      align={align}
      triggerClassName="grid h-11 w-11 place-items-center rounded-full hover:bg-sand"
      trigger={<Avatar name={name} url={avatarUrl} decorative />}
    >
      <div className="px-3 pb-2 pt-2">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="text-xs capitalize text-muted">{role}</p>
      </div>
      {role === "engineer" && (
        <Link href={href("profiles.overview")}>
          <Icon name="user" />
          Your profile
        </Link>
      )}
      <Link href={roleDashboard(role)}>
        <Icon name="grid" />
        Dashboard
      </Link>
      {settings && (
        <Link href={settings}>
          <Icon name="settings" />
          Settings
        </Link>
      )}
      <form action={logoutAction} className="mt-1 border-t border-line pt-1">
        <button type="submit">
          <Icon name="logout" />
          Log out
        </button>
      </form>
    </Menu>
  );
}
