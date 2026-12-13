import Link from "next/link";
import type { ReactNode } from "react";
import { href } from "@/lib/routes";
import { Logo } from "./Logo";

/** Sign-in and sign-up pages: one centred card on sand, minimal chrome. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center bg-sand px-4 py-8 sm:py-14">
      <Logo className="mb-8" />
      <main id="main" className="page-fade w-full max-w-[440px] rounded-card border border-line bg-white p-6 shadow-card sm:p-8">
        {children}
      </main>
      <p className="mt-6 text-sm text-muted">
        <Link href={href("home.index")} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">
          Back to Engineers Co
        </Link>
      </p>
    </div>
  );
}
