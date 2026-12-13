/**
 * Which services this process uses: SERVICES=mock|http wins; otherwise MOCK=1 or
 * NODE_ENV=development means mock; anything else is http. Read on every call so tests can stub env.
 * Framework-free so the mock layer, middleware and session code can share it.
 */
export function servicesMode(): "mock" | "http" {
  const s = process.env.SERVICES;
  if (s === "mock" || s === "http") return s;
  if (process.env.MOCK === "1" || process.env.NODE_ENV === "development") return "mock";
  return "http";
}

/** True when mock services (and the /dev tools and demo password) are in use. The single gate for dev-only code. */
export function isMockMode(): boolean {
  return servicesMode() === "mock";
}
