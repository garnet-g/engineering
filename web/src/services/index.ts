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

async function scenarioCookie(): Promise<string | undefined> {
  try {
    return (await cookies()).get("dev_scenario")?.value;
  } catch (e) {
    // Only the outside-request-scope case is expected; Next control-flow errors must propagate.
    if (e instanceof Error && /outside a request scope/i.test(e.message)) return undefined;
    throw e;
  }
}

/** The services for this request: mock (in-process) or http (backend REST API). */
export async function getServices(): Promise<Services> {
  if (isMockMode()) {
    return createMockServices({ flags: parseScenarioCookie(await scenarioCookie()), now: mockNow });
  }
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required when SERVICES=http (set MOCK=1 for mock data)");
  // The backend token comes from the sealed session once auth lands (Task 5).
  return createHttpServices({ baseUrl, token: null });
}
