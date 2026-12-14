import type { ReactNode } from "react";
import { CsrfMeta, csrfToken } from "@/components/layout/CsrfMeta";
import { requireRole } from "@/lib/auth/guards";

/**
 * Engineer area (/me). The middleware already sent anyone else away; this checks again (matcher
 * gaps) before anything renders. Each page renders its own AppShell, since the shell holds the h1.
 */
export default async function EngineerLayout({ children }: { children: ReactNode }) {
  await requireRole("engineer");
  return (
    <>
      <CsrfMeta token={await csrfToken()} />
      {children}
    </>
  );
}
