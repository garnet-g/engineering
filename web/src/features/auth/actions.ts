"use server";

import { redirect } from "next/navigation";
import { endSession } from "@/lib/auth/session";
import { href } from "@/lib/routes";

/** Log out (a POST, from the account menu): the session is destroyed, then home with `signed_out=1`. */
export async function logoutAction(): Promise<never> {
  await endSession();
  redirect(href("home.index", {}, { signed_out: "1" }));
}
