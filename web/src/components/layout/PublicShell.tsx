import type { ReactNode } from "react";
import type { CurrentUser } from "@/contracts/auth";
import { BottomTabs } from "./BottomTabs";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { publicTabs } from "./nav";

/** Public pages: sticky header, main, footer, and the tab bar below md (720px). */
export function PublicShell({ user, children }: { user: CurrentUser | null; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header user={user} />
      <main id="main" className="page-fade flex-1">
        {children}
      </main>
      <Footer />
      <BottomTabs items={publicTabs(user)} className="md:hidden" />
    </div>
  );
}
