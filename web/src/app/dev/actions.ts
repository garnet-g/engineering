"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/mode";
import { href } from "@/lib/routes";
import { demoUser, resetMockStore, SCENARIO_COOKIE, serialiseScenarios } from "@/services/dev";

// Dev toolbar actions. Mock mode only (404 otherwise). Server Actions are POST-only; the middleware
// refuses a cross-origin or Origin-less POST and Next checks Origin against Host again.

const ANONYMOUS = "anonymous";

function mockOnly(): void {
  if (!isMockMode()) notFound();
}

/** Sign in as a demo account (a fresh session: nothing carries over), or sign out with "anonymous". */
export async function switchAccountAction(formData: FormData): Promise<never> {
  mockOnly();
  const key = formData.get("account");
  if (key === ANONYMOUS) {
    await endSession();
  } else {
    const user = await demoUser(key); // throws "Unknown account" for anything else
    if (!user) throw new Error("That demo account is missing from the mock store. Reset the data first.");
    await startSession(user.id);
  }
  redirect(href("dev.index"));
}

/** Set the scenario cookie from the ticked boxes (known flags only); none ticked clears it. */
export async function setScenariosAction(formData: FormData): Promise<never> {
  mockOnly();
  const value = serialiseScenarios(formData.getAll("flag"));
  const jar = await cookies();
  if (value) {
    jar.set(SCENARIO_COOKIE, value, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test",
    });
  } else {
    jar.delete(SCENARIO_COOKIE);
  }
  redirect(href("dev.index"));
}

/** Restore the mock store from the fixtures. */
export async function resetStoreAction(): Promise<never> {
  mockOnly();
  resetMockStore();
  redirect(href("dev.index"));
}
