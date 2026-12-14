"use client";

import { ErrorPanel } from "@/components/layout/ErrorPanel";
import { PublicShell } from "@/components/layout/PublicShell";
import { buttonClasses } from "@/components/ui/Button";
import { href } from "@/lib/routes";

/**
 * 500 for any page (layouts included, except the root layout: global-error.tsx). It cannot read the
 * session or services, so the header shows the signed-out state. The error's own text is never shown.
 */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PublicShell user={null}>
      <ErrorPanel
        code="Error 500"
        title="Something went wrong"
        actions={
          <>
            <button type="button" onClick={reset} className={buttonClasses("primary")}>
              Try again
            </button>
            {/* A full page load: the error may have come from the shared layout. */}
            <a href={href("home.index")} className={buttonClasses("secondary")}>
              Home
            </a>
          </>
        }
      >
        <p>We could not load this page. Try again in a moment. If it keeps happening, contact us.</p>
      </ErrorPanel>
    </PublicShell>
  );
}
