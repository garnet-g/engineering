import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { AuthFooter, AuthHeading, redirectSignedIn, TextLink } from "@/features/auth/page-helpers";
import { href, type RouteName } from "@/lib/routes";

export const metadata: Metadata = { title: "Create an account" };

const CHOICES: { route: RouteName; icon: IconName; title: string; text: string }[] = [
  { route: "auth.register_engineer", icon: "user", title: "I am an engineer", text: "Build a profile, apply for roles and hear from employers." },
  { route: "auth.register_employer", icon: "building", title: "I am hiring", text: "Post jobs, review applicants and message candidates." },
];

/** A03 choose a role: two large cards. */
export default async function RegisterPage() {
  await redirectSignedIn();
  return (
    <>
      <AuthHeading title="Create an account">One account has one role. Choose the one that fits.</AuthHeading>
      <ul className="grid gap-4">
        {CHOICES.map((c) => (
          <li key={c.route}>
            <Link
              href={href(c.route)}
              className="flex items-start gap-4 rounded-card border border-line bg-white p-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink motion-reduce:transform-none"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sand text-accent-dark">
                <Icon name={c.icon} />
              </span>
              <span className="grid gap-1">
                <span className="text-lg font-bold">{c.title}</span>
                <span className="text-[15px] text-muted">{c.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <AuthFooter>
        Already have an account? <TextLink href={href("auth.login")}>Log in</TextLink>
      </AuthFooter>
    </>
  );
}
