import { expect, type APIRequestContext, type Page } from "@playwright/test";
import type { Account } from "./manifest";

export const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? "3100"}`;

type Target = Page | APIRequestContext;
const requestOf = (t: Target): APIRequestContext => ("request" in t ? t.request : t);

/**
 * The `$ACTION_ID_<id>` field Next renders into the /dev form whose HTML contains `marker`, so a
 * test can post it the way a browser without JavaScript does.
 */
async function devAction(request: APIRequestContext, marker: string): Promise<string> {
  const html = await (await request.get("/dev")).text();
  const form = html.split("<form").find((f) => f.includes(marker));
  const id = form?.match(/name="(\$ACTION_ID_[0-9a-f]+)"/)?.[1];
  if (!id) throw new Error(`No /dev form with ${marker}`);
  return id;
}

/** POST a /dev form (no-JS style, same Origin) and expect the redirect back to /dev. */
export async function devPost(t: Target, marker: string, fields: Record<string, string | string[]> = {}) {
  const request = requestOf(t);
  const actionId = await devAction(request, marker);
  const form = new FormData();
  form.append(actionId, "");
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) form.append(k, one);
  const res = await request.post("/dev", { multipart: form, headers: { origin: BASE_URL }, maxRedirects: 0 });
  expect(res.status(), `POST /dev (${marker})`).toBe(303);
  return res;
}

/** Sign in as a demo account (or sign out with "anon") through the /dev switch. Cookies land in the page's context. */
export async function loginAs(t: Target, account: Account | "anon"): Promise<void> {
  await devPost(t, 'name="account"', { account: account === "anon" ? "anonymous" : account });
}

/** Set the dev scenarios (none clears them). */
export async function setScenarios(t: Target, flags: string[]): Promise<void> {
  await devPost(t, 'name="flag"', { flag: flags });
}

/** Put the mock store back to the fixtures. */
export async function resetData(t: Target): Promise<void> {
  await devPost(t, "Reset mock data");
}
