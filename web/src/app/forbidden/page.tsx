import type { Metadata } from "next";
import { ErrorPanel } from "@/components/layout/ErrorPanel";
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
      <ErrorPanel
        code="Error 403"
        title="You do not have access to this page"
        actions={
          <>
            {user ? (
              <Button href={roleDashboard(user.role)}>Go to your dashboard</Button>
            ) : (
              <Button href={href("auth.login")}>Log in</Button>
            )}
            <Button href={href("home.index")} variant="secondary">
              Home
            </Button>
          </>
        }
      >
        <p>
          {message ??
            (user
              ? "Your account cannot open this page. If you think it should, ask your company owner or contact us."
              : "Log in with an account that can open this page.")}
        </p>
      </ErrorPanel>
    </PublicShell>
  );
}
