import "server-only";
import { cookies } from "next/headers";
import type { Services } from "@/contracts/services";
import { createHttpServices } from "@/http";
import { createMockServices } from "@/mock";
import { mockNow } from "@/mock/clock";
import { parseScenarioCookie } from "@/mock/scenarios";

/**
 * Which services this process uses: SERVICES=mock|http wins; otherwise MOCK=1 or
 * NODE_ENV=development means mock; anything else is http.
 */
export function servicesMode(): "mock" | "http" {
  const s = process.env.SERVICES;
  if (s === "mock" || s === "http") return s;
  if (process.env.MOCK === "1" || process.env.NODE_ENV === "development") return "mock";
  return "http";
}

/** True when mock services (and the /dev tools) are in use. The single gate for dev-only pages. */
export function isMockMode(): boolean {
  return servicesMode() === "mock";
}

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
  // never prerendered at build time with no backend). The backend token comes from the sealed
  // session here once auth lands (Task 5).
  if (!req) await scenarioCookie();
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required when SERVICES=http (set MOCK=1 for mock data)");
  return createHttpServices({ baseUrl, token: null });
}
