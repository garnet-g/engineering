import type { ReactNode } from "react";
import { PublicShell } from "@/components/layout/PublicShell";
import { getCurrentUser } from "@/lib/auth/current-user";

/** Public pages: the header and tab bar follow the signed-in user (re-read from the session). */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell user={await getCurrentUser()}>{children}</PublicShell>;
}
