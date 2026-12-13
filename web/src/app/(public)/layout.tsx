import type { ReactNode } from "react";
import { PublicShell } from "@/components/layout/PublicShell";

// The signed-in user is read from the session once auth lands (Task 5); until then, signed out.
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell user={null}>{children}</PublicShell>;
}
