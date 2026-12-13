import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { href, roleDashboard } from "@/lib/routes";

export const metadata: Metadata = { title: "No access", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Fixed text per reason; the query value is only ever a lookup key, never shown.
const REASONS: Record<string, string> = {
  verify_email: "Verify your email address to continue.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * 403 page. The middleware rewrites here with status 403 for a signed-in user without the right
 * role or permission (and answers 403 to a direct visit); guards redirect here as defence in depth.
 */
export default async function ForbiddenPage({ searchParams }: Props) {
  const user = await getCurrentUser();
  const reason = (await searchParams).reason;
  const message = typeof reason === "string" && Object.hasOwn(REASONS, reason) ? REASONS[reason] : null;
  return (
    <PublicShell user={user}>
      <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
        <div className="mx-auto my-10 max-w-[560px] rounded-card border border-line bg-white p-6 text-center sm:my-16 sm:p-8">
          <p className="font-heading text-5xl font-extrabold text-accent-dark">403</p>
          <h1 className="mt-3 text-[28px] font-extrabold leading-tight">You do not have access to this page</h1>
          <p className="mt-3 text-muted">
            {message ??
              (user
                ? "Your account cannot open this page. If you think it should, ask your company owner or contact us."
                : "Log in with an account that can open this page.")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {user ? (
              <Button href={roleDashboard(user.role)}>Go to your dashboard</Button>
            ) : (
              <Button href={href("auth.login")}>Log in</Button>
            )}
            <Button href={href("jobs.list")} variant="secondary">
              Browse jobs
            </Button>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
