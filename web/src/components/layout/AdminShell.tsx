import type { ReactNode } from "react";
import type { CurrentUser } from "@/contracts/auth";
import { isMockMode } from "@/services";
import { AppShell } from "./AppShell";
import { adminNav } from "./nav";

/** Admin area: the app shell, denser, with an environment and role strip. Nav follows permissions. */
export function AdminShell({ user, title, actions, children }: { user: CurrentUser; title: string; actions?: ReactNode; children: ReactNode }) {
  const mock = isMockMode();
  const strip = (
    <div role="note" aria-label="Environment" className="flex min-h-8 items-center gap-3 bg-ink px-4 text-xs font-semibold text-white sm:px-6">
      <span className="rounded-full bg-white/15 px-2 py-0.5">{mock ? "Mock data" : "Live"}</span>
      <span className="truncate">Admin · {user.name}</span>
      {user.permissions.length > 0 && (
        <span className="hidden truncate font-normal text-white/80 sm:inline">Permissions: {user.permissions.join(", ")}</span>
      )}
    </div>
  );
  return (
    <AppShell user={user} nav={adminNav(user)} title={title} actions={actions} strip={strip} dense>
      {children}
    </AppShell>
  );
}
