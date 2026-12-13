"use client";

import { Logo } from "@/components/layout/Logo";
import { buttonClasses } from "@/components/ui/Button";
import { href } from "@/lib/routes";

/**
 * 500 for any page (layouts included, except the root layout: global-error.tsx). It cannot read the
 * session or services, so it shows only the logo, an apology, retry and home.
 */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="grid min-h-screen place-items-center bg-sand px-4 py-10">
      <div className="w-full max-w-[520px] rounded-card border border-line bg-white p-6 text-center sm:p-8">
        <Logo className="justify-center" />
        <h1 className="mt-6 text-[28px] font-extrabold leading-tight">Something went wrong</h1>
        <p className="mt-3 text-muted">We could not load this page. Try again in a moment. If it keeps happening, contact us.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className={buttonClasses("primary")}>
            Try again
          </button>
          {/* A full page load: the error may have come from the shared layout. */}
          <a href={href("home.index")} className={buttonClasses("secondary")}>
            Home
          </a>
        </div>
      </div>
    </main>
  );
}
