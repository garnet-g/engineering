import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import type { CurrentUser } from "@/contracts/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { href, roleDashboard } from "@/lib/routes";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The first value of a query parameter (repeated parameters: the first one). */
export function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Signed-in visitors have no business on sign-in and sign-up pages: their dashboard instead. */
export async function redirectSignedIn(): Promise<void> {
  const user = await getCurrentUser();
  if (user) redirect(roleDashboard(user.role));
}

/** Where a user changes their phone number, or null for roles without a settings page. */
export function accountSettings(user: CurrentUser): string | null {
  if (user.role === "engineer") return href("profiles.settings", { tab: "account" });
  if (user.role === "employer") return href("employers.settings", { tab: "account" });
  return null;
}

/** The page's h1 and the line under it, as every auth screen opens. */
export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[26px] font-extrabold leading-tight sm:text-[30px]">{title}</h1>
      {children && <p className="mt-2 text-[15px] text-muted">{children}</p>}
    </div>
  );
}

export const TEXT_LINK = "inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:text-accent-dark";

/** A quiet line of links under a form ("New here? Create an account"). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <div className="mt-6 border-t border-line pt-4 text-[15px]">{children}</div>;
}

export function TextLink({ href: to, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={to} className={TEXT_LINK}>
      {children}
    </Link>
  );
}
