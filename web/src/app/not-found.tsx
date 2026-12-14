import type { Metadata } from "next";
import { ErrorPanel } from "@/components/layout/ErrorPanel";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/Button";
import type { CurrentUser } from "@/contracts/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

/** The signed-in user for the header, or null when the lookup fails: a 404 must never turn into a 500. */
async function headerUser(): Promise<CurrentUser | null> {
  try {
    return await getCurrentUser();
  } catch {
    return null;
  }
}

/** 404 for every unknown path, `notFound()`, and records the viewer may not see. */
export default async function NotFound() {
  return (
    <PublicShell user={await headerUser()}>
      <ErrorPanel
        code="Error 404"
        title="We could not find that page"
        actions={
          <>
            <Button href={href("jobs.list")}>Browse jobs</Button>
            <Button href={href("home.index")} variant="secondary">
              Home
            </Button>
          </>
        }
      >
        <p>The link may be old or mistyped, or the page may have been removed.</p>
      </ErrorPanel>
    </PublicShell>
  );
}
