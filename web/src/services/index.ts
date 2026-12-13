import "server-only";
import { cookies } from "next/headers";
import type { Services } from "@/contracts/services";
import { createHttpServices } from "@/http";
import { createMockServices } from "@/mock";
import { mockNow } from "@/mock/clock";
import { parseScenarioCookie } from "@/mock/scenarios";
import { readSession, SESSION_COOKIE } from "@/lib/auth/session";
import { isMockMode } from "@/lib/mode";

export { isMockMode, servicesMode } from "@/lib/mode";

/**
 * The current time for pages: the mock clock in mock mode (MOCK_NOW freezes it, so fixture dates,
 * "posted 2 days ago" and "closed on" agree), real time otherwise.
 */
export function now(): Date {
  return isMockMode() ? mockNow() : new Date();
}

async function scenarioCookie(): Promise<string | undefined> {
  try {
    return (await cookies()).get("dev_scenario")?.value;
  } catch (e) {
    // Only the outside-request-scope case is expected; Next control-flow errors must propagate.
    if (e instanceof Error && /outside a request scope/i.test(e.message)) return undefined;
    throw e;
  }
}

/** The backend session token (the sealed session's sid), or null when signed out. */
async function backendToken(req?: { cookies: RequestCookies }): Promise<string | null> {
  const raw = req ? req.cookies.get(SESSION_COOKIE)?.value : await sessionCookie();
  if (!raw) return null;
  return (await readSession(raw)).sid ?? null;
}

async function sessionCookie(): Promise<string | undefined> {
  try {
    return (await cookies()).get(SESSION_COOKIE)?.value;
  } catch (e) {
    if (e instanceof Error && /outside a request scope/i.test(e.message)) return undefined;
    throw e;
  }
}

/** Cookies as middleware sees them (NextRequest.cookies). */
export type RequestCookies = { get(name: string): { value: string } | undefined };

/**
 * The services for this request: mock (in-process) or http (backend REST API). Middleware passes its
 * request so the scenario cookie is read from it; pages, layouts and actions call it with no argument.
 */
export async function getServices(req?: { cookies: RequestCookies }): Promise<Services> {
  if (isMockMode()) {
    const scenario = req ? req.cookies.get("dev_scenario")?.value : await scenarioCookie();
    return createMockServices({ flags: parseScenarioCookie(scenario), now: mockNow });
  }
  // Reading the request's cookies keeps every page that uses services dynamic (rendered per request,
  // never prerendered at build time with no backend).
  if (!req) await scenarioCookie();
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required when SERVICES=http (set MOCK=1 for mock data)");
  return createHttpServices({ baseUrl, token: await backendToken(req) });
}
