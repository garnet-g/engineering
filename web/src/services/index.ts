import "server-only";
import { cookies } from "next/headers";
import type { Services } from "@/contracts/services";
import { createHttpServices } from "@/http";
import { createMockServices } from "@/mock";
import { mockNow } from "@/mock/clock";
import { parseScenarioCookie } from "@/mock/scenarios";

function mode(): "mock" | "http" {
  const s = process.env.SERVICES;
  if (s === "mock" || s === "http") return s;
  return process.env.MOCK === "1" ? "mock" : "http";
}

async function scenarioCookie(): Promise<string | undefined> {
  try {
    return (await cookies()).get("dev_scenario")?.value;
  } catch {
    return undefined; // outside a request scope
  }
}

/** The services for this request: mock (in-process) or http (backend REST API). */
export async function getServices(): Promise<Services> {
  if (mode() === "mock") {
    return createMockServices({ flags: parseScenarioCookie(await scenarioCookie()), now: mockNow });
  }
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required when SERVICES=http");
  // The backend token comes from the sealed session once auth lands (Task 5).
  return createHttpServices({ baseUrl, token: null });
}
