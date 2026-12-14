import "server-only";
import { notFound } from "next/navigation";
import type { CurrentUser } from "@/contracts/auth";
import { getCurrentUser, userForSession } from "@/lib/auth/current-user";
import { getSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/mode";
import { createMockServices } from "@/mock";
import { mockNow } from "@/mock/clock";
import {
  DEMO_ACCOUNTS,
  DEMO_CODE,
  DEMO_PASSWORD,
  DEMO_RECOVERY_CODE,
  DEMO_VERIFY_TOKEN,
  EXPIRED_RESET_TOKEN,
  EXPIRED_VERIFY_TOKEN,
  isAccountKey, type AccountKey, type DemoAccount } from "@/mock/fixtures/users";
import { createSocialUser, outboxInStore, type OutboxEntry } from "@/mock/services/auth";
import { SCENARIO_FLAGS, parseScenarioCookie, type ScenarioFlag } from "@/mock/scenarios";
import { getStore, resetStore } from "@/mock/store";
import { href } from "@/lib/routes";

/**
 * The /dev toolbar's way into the mock host. Pages and actions may not import src/mock (lint rule),
 * so the demo accounts, scenario list and store reset are reached through here. Every function
 * answers 404 (notFound) unless mock services are in use: none of this exists otherwise.
 */

export type { AccountKey, DemoAccount, OutboxEntry, ScenarioFlag };
export const SCENARIO_COOKIE = "dev_scenario";

export const SCENARIO_LABELS: Record<ScenarioFlag, string> = {
  email_unverified: "Email not verified",
  phone_unverified: "Phone not verified",
  profile_low: "Profile under 60 percent",
  twofa: "Two-factor sign-in on",
  rate_limited: "Rate limited (429)",
  expired_job: "Expired job",
  empty_lists: "Empty lists",
  server_error: "Server error (500)",
};

function mockOnly(): void {
  if (!isMockMode()) notFound();
}

export function demoAccounts(): DemoAccount[] {
  mockOnly();
  return Object.values(DEMO_ACCOUNTS);
}

export function demoPasswordForToolbar(): string {
  mockOnly();
  return DEMO_PASSWORD;
}

export function scenarioFlags(): readonly ScenarioFlag[] {
  mockOnly();
  return SCENARIO_FLAGS;
}

/** Known flags only, in the canonical order, as the cookie stores them. */
export function serialiseScenarios(values: unknown[]): string {
  mockOnly();
  const picked = parseScenarioCookie(values.filter((v): v is string => typeof v === "string").join(","));
  return SCENARIO_FLAGS.filter((f) => picked.has(f)).join(",");
}

export function parseScenarios(cookie: string | undefined): Set<ScenarioFlag> {
  mockOnly();
  return parseScenarioCookie(cookie);
}

/** The demo user for `key` as the store has it now, or null when the store was wiped. Unknown key: throws. */
export async function demoUser(key: unknown): Promise<CurrentUser | null> {
  mockOnly();
  if (!isAccountKey(key)) throw new Error("Unknown account");
  return createMockServices({ flags: new Set(), now: mockNow }).auth.getUser(DEMO_ACCOUNTS[key as AccountKey].user.id, null /* mock: no backend session */);
}

/**
 * The signed-in user for the toolbar itself. Unlike getCurrentUser it ignores the server_error
 * scenario, so /dev keeps working while every other page shows its error state. Account-level
 * scenarios (email_unverified, phone_unverified) still apply.
 */
export async function toolbarUser(cookie: string | undefined): Promise<CurrentUser | null> {
  mockOnly();
  const flags = parseScenarioCookie(cookie);
  if (!flags.has("server_error")) return getCurrentUser();
  flags.delete("server_error");
  return userForSession(createMockServices({ flags, now: mockNow }), await getSession());
}

export function resetMockStore(): void {
  mockOnly();
  resetStore();
}

/** The codes every mock authenticator app and text message "shows". */
export function demoCodes(): { code: string; recovery: string } {
  mockOnly();
  return { code: DEMO_CODE, recovery: DEMO_RECOVERY_CODE };
}

/** What the mock sent (verify and reset links, texts), newest first. /dev is the mock inbox. */
export function mockOutbox(): OutboxEntry[] {
  mockOnly();
  return [...outboxInStore(getStore())].reverse();
}

/** Mock stand-in for a social provider callback: a new account with no role yet. Returns its id. */
export function mockSocialSignup(provider: "google" | "linkedin"): { userId: string; challenge: string } {
  mockOnly();
  return createSocialUser(provider, mockNow().getTime());
}

/** Seeded email links in each state, for checking A07 and A10 by hand. */
export function demoAuthLinks(): [string, string][] {
  mockOnly();
  return [
    ["Verify email: ok", href("auth.verify_email", { token: DEMO_VERIFY_TOKEN })],
    ["Verify email: expired", href("auth.verify_email", { token: EXPIRED_VERIFY_TOKEN })],
    ["Verify email: invalid", href("auth.verify_email", { token: "no-such-link-0000000000000000" })],
    ["Reset password: expired link", href("auth.reset", { token: EXPIRED_RESET_TOKEN })],
    ["Reset password: malformed link", href("auth.reset", { token: "x" })],
  ];
}
