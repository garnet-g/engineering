"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { endSession, getSession } from "@/lib/auth/session";
import { href } from "@/lib/routes";
import { getServices } from "@/services";
import { revokeBestEffort } from "./logout";

/**
 * Log out (a POST, from the account menu). Guarded like every action: an expired session goes to
 * login. The backend session is revoked first, best effort: the cookie is cleared even when that
 * fails or hangs (after LOGOUT_TIMEOUT_MS), then home with `signed_out=1`.
 */
export async function logoutAction(): Promise<never> {
  await requireUser();
  const { sid } = await getSession();
  // Best effort and at most LOGOUT_TIMEOUT_MS: a slow or failing backend never keeps the cookie alive.
  if (sid) await revokeBestEffort(async () => (await getServices()).auth.logout(sid));
  await endSession();
  redirect(href("home.index", {}, { signed_out: "1" }));
}
