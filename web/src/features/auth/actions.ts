"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { endSession, getSession } from "@/lib/auth/session";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

/**
 * Log out (a POST, from the account menu). Guarded like every action: an expired session goes to
 * login. The backend session is revoked first, best effort: the cookie is cleared even when that
 * fails, then home with `signed_out=1`.
 */
export async function logoutAction(): Promise<never> {
  await requireUser();
  const { sid } = await getSession();
  if (sid) {
    try {
      await (await getServices()).auth.logout(sid);
    } catch {
      // The backend session expires on its own; signing out here must not depend on it.
    }
  }
  await endSession();
  redirect(href("home.index", {}, { signed_out: "1" }));
}
